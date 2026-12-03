# Process Lifecycle, Environment Sanitization & Stdio IPC

This document specifies how Orca spawns, isolates, sanitizes, monitors, and terminates external CLI processes across Linux, macOS, and Windows Subsystem for Linux (WSL).

---

## 1. Process Lifecycle State Machine

Orca manages CLI child processes through `AcpStructuredChildren` and `startAcpStructuredSession`. A CLI process progresses through five deterministic states:

```mermaid
stateDiagram-v2
    [*] --> Starting: acquire() called
    Starting --> Ready: JSON-RPC initialize & session/new acknowledged
    Starting --> Failed: Binary not found / auth missing / version unsupported
    
    Ready --> ActiveTurn: session/prompt dispatched
    ActiveTurn --> Ready: stopReason (end_turn / tool_complete)
    ActiveTurn --> Steered: User sends mid-turn correction
    ActiveTurn --> Stopping: User clicks "Square" Stop button
    
    Stopping --> Dead: Process exits within ACP_STOP_GRACE_MS (3000ms)
    Stopping --> Killed: SIGKILL dispatched after grace expiry
    Ready --> Dead: Session closed / chat deleted
    Dead --> [*]
```

### Lifecycle Guarantees:
1. **Single-Flight Concurrency**: Exactly one child process owns a session at any moment. Calling `acquire()` on an existing session id terminates any prior child before opening the new one (`this.children.stop(sessionId)`).
2. **Deterministic Startup Handshake**: The child is not marked `Ready` until:
   - The OS process spawns successfully.
   - The JSON-RPC `initialize` handshake completes.
   - The `session/new` (or `load` / `resume`) endpoint returns a confirmed `sessionId`.
3. **Timed Teardown (`ACP_STOP_GRACE_MS`)**:
   When the user interrupts a turn, Orca dispatches `SIGTERM` (or ACP `session/stop`). A timer of `ACP_STOP_GRACE_MS` (3,000 ms) starts. If the process does not terminate within 3 seconds, Orca issues `SIGKILL` to prevent orphaned sub-processes from consuming CPU or holding file locks.

---

## 2. Environment Sanitization & Security Isolation

External CLI agents inherit host environment variables, which presents two serious hazards:
1. **Secret & Token Leakage**: Unintended environment variables (e.g. internal bearer tokens, developer credentials, staging keys) leaking into LLM tool contexts.
2. **Host Configuration Pollution**: Sub-processes spawning with unwanted Node flags, proxy overrides, or updater loops.

### Universal Environment Scrubbing
Before spawning any structured agent child, Orca strips hazardous variables defined in `STRUCTURED_CHILD_ENV_TO_DELETE`:
- `ELECTRON_RUN_AS_NODE`: Prevents child processes from attempting to hook into Electron host internals.
- `NODE_OPTIONS`: Prevents malicious or misconfigured preload scripts or inspectors (`--inspect`, `--require`) from hijacking the agent runtime.
- Host debuggers and telemetry flags (`ORCA_DEBUG`, `VSCODE_INSPECTION_OPTIONS`).

### Agent-Specific Scrubbing Rules

```mermaid
flowchart LR
    HostEnv["Host Environment (NodeJS.ProcessEnv)"] --> UniversalScrub["Universal Scrub (Strip Electron/Node internals)"]
    
    UniversalScrub --> AgyScrub["Antigravity Scrub<br/>- Canonicalize AGY_CLI_DISABLE_AUTO_UPDATE<br/>- Isolate GEMINI_DIR when not host-managed"]
    UniversalScrub --> OpenCodeScrub["OpenCode Scrub<br/>- Set OPENCODE_CLIENT='acp'<br/>- Set OPENCODE_ENABLE_QUESTION_TOOL='false'<br/>- Strip auth tokens if custom profile active"]
    UniversalScrub --> ClaudeScrub["Claude Scrub<br/>- Pin CLAUDE_CONFIG_DIR<br/>- Enforce non-interactive TTY mode"]
    
    AgyScrub --> FinalEnv["Sanitized Child Process Environment"]
    OpenCodeScrub --> FinalEnv
    ClaudeScrub --> FinalEnv
```

#### Antigravity (`agy`) Host Scrubbing:
- Windows casing canonicalization: Strips case variations of updater flags (e.g. `Agy_Cli_Disable_Auto_Update`) so the canonical uppercase `AGY_CLI_DISABLE_AUTO_UPDATE=1` is strictly respected.
- Account Home Isolation: When Orca manages the account (`--gemini-dir`), host `~/.gemini` directories are quarantined from the child process.

#### OpenCode (`opencode`) Scrubbing:
- Enforces `OPENCODE_CLIENT=acp` to force stdio mode.
- Sets `OPENCODE_ENABLE_QUESTION_TOOL=false` for OpenCode 1.x (since 1.x cannot handle interactive ACP questions). OpenCode 2.x negotiates form capability dynamically.

---

## 3. Cross-Platform Pathing & WSL Drive Isolation

In Windows Subsystem for Linux (WSL), Windows drives are automatically mounted at `/mnt/c/`, `/mnt/d/`, etc. This creates severe performance degradation and cross-system binary conflicts:
- Windows executables (e.g., `cmd.exe`, `powershell.exe`) present on the Windows PATH can be accidentally invoked by Linux agent scripts.
- I/O over `/mnt/` is 10x slower than the native ext4 WSL virtual drive (`\\wsl$\...`).

### The Drive Isolation Policy (`withoutWindowsDriveMountDirs`)
When Orca runs inside WSL or coordinates a WSL guest agent:
1. Orca inspects `process.env.PATH`.
2. All `/mnt/[a-z]/...` directories are filtered out before launching native Linux CLI agents.
3. If an agent binary resides on a Windows drive mount, Orca rejects execution (`wsl-distro-cli-refusal.ts`), instructing the user to install the Linux-native binary inside the WSL root filesystem.

---

## 4. Stdio Framing & Buffer Management

Communication over standard input/output relies on newline-delimited JSON-RPC frames:
- **Framing**: Each JSON-RPC request and response must be terminated by `\n`.
- **Backpressure & Deadlock Avoidance**: Because large payloads (e.g., massive file diffs or multi-page design trees) can exceed OS pipe buffer capacities (typically 64 KB on Linux), Orca never writes synchronously blocking buffers. Instead, stdout is read via streaming NDJSON chunks (`readline` interface) and parsed asynchronously.
- **Stderr Routing**: Anything emitted to `stderr` by the CLI agent is captured separately in Orca's diagnostic session log and is not allowed to pollute the JSON-RPC parsing pipeline.
