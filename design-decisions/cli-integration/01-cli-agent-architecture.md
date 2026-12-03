# CLI Agent Architecture & Protocol Tiers

This document details the multi-tier CLI agent integration architecture in Orca, explaining how command-line AI coding assistants (`agy`, `claude`, `opencode`, `omp`, `grok`, `cursor`, `hermes`) are orchestrated, abstracted, and rendered within the Orca Chat UI and `orca-pen-dev` custom editor.

---

## 1. Architectural Philosophy: Structured RPC vs Terminal Scraping

Many AI-assisted development environments run CLI tools inside pseudo-terminals (PTYs) and attempt to parse raw ANSI escape codes and terminal text to infer model output and status. Orca rejects this approach for primary chat interactions in favor of **Structured Agent Protocols**.

```mermaid
flowchart TD
    User["User Input in Chat UI / Custom Editor"] --> SessionAdapter["Structured Agent Session Wire"]
    
    SessionAdapter -->|JSON-RPC 2.0 over Stdio| ACP["ACP Structured Engine<br/>(agy, opencode, omp, grok, etc.)"]
    SessionAdapter -->|NDJSON Event Stream| Claude["Claude Structured Engine<br/>(claude --output-format stream-json)"]
    SessionAdapter -->|Fallback PTY Shell| PTY["TerminalHost (Interactive PTY)<br/>(Bash/Zsh Shell Tabs)"]

    ACP -->|agent_message_chunk / tool_call| Timeline["Unified Timeline & React Message List"]
    Claude -->|assistant / thinking / tool_use| Timeline
    PTY -->|xterm.js ANSI Stream| TermView["Interactive Terminal Tab"]
```

### Why Structured Protocols?
1. **Zero Heuristics & Deterministic State**: In a PTY, detecting whether an agent is generating code, thinking, executing a bash script, or waiting for user confirmation requires brittle regexes that break on CLI updates. Structured protocols provide typed payloads (`agent_thought_chunk`, `tool_call`, `session/request_permission`).
2. **First-Class Tool Inspection & Diffs**: Structured tool invocations carry explicit arguments, targeted files, and exit receipts, enabling the Chat UI to render interactive diff editors, collapsible syntax-highlighted code blocks, and granular undo buttons.
3. **Out-of-Band Permission Gates**: When an agent attempts an unsafe action (e.g., executing shell commands, deleting directories, writing outside workspace boundaries), the structured protocol halts execution via a formal RPC handshake (`session/request_permission`), prompting the user via an interactive card instead of jamming the terminal input buffer.

---

## 2. The Three Integration Tiers

Orca categorizes all external agent runtimes into three operational tiers:

| Tier | Protocol / Transport | Primary Agents Supported | Key Strengths | Limitations |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: ACP (Agent Client Protocol)** | JSON-RPC 2.0 over `stdio` | `agy` (Antigravity), `opencode` (1.x & 2.x), `omp`, `grok`, `cursor`, `hermes`, `goose`, `kimi`, `cline` | Open industry standard; bidirectional; dynamic tool & model discovery; granular capability negotiation; native MCP injection | Requires CLI runtime to implement ACP server specifications |
| **Tier 2: Claude Stream JSON** | Newline-Delimited JSON (NDJSON) over stdout/stdin | Anthropic `claude` CLI (`claude -p ... --output-format stream-json`) | Native Claude Code features; zero external daemon dependencies; rich thinking traces | Unidirectional streaming during turn; requires custom permission hooks |
| **Tier 3: Terminal PTY Host** | Virtual Terminal (`node-pty` / xterm.js) | Interactive bash sessions, legacy CLI workflows | Full human-in-the-loop control; runs any arbitrary shell command | Lacks structured timeline events; cannot embed native canvas/custom editor controls |

---

## 3. Tier 1: ACP (Agent Client Protocol) Deep-Dive

ACP is Orca's flagship structured agent protocol. Orca's main process implements an ACP client that spawns the agent CLI as a child process and communicates over standard input/output.

### ACP Handshake & Turn Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Composer
    participant Main as Orca Main Process (AcpStructuredSessionAdapter)
    participant Agent as Agent CLI (e.g. agy acp / opencode acp)
    participant UI as Chat UI / Editor Timeline

    Note over Main,Agent: Phase 1: Initialization & Capability Handshake
    Main->>Agent: spawn("agy", ["acp"])
    Main->>Agent: {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"clientInfo":{"name":"Orca","version":"..."}}}
    Agent-->>Main: {"jsonrpc":"2.0","id":1,"result":{"agentCapabilities":{"loadSession":true,"sessionCapabilities":{"resume":true}}}}

    Note over Main,Agent: Phase 2: Session Establishment & MCP Binding
    Main->>Agent: {"jsonrpc":"2.0","id":2,"method":"session/new","params":{"cwd":"/path/to/project","mcpServers":[...]}}
    Agent-->>Main: {"jsonrpc":"2.0","id":2,"result":{"sessionId":"s-7f8a91"}}

    Note over User,UI: Phase 3: Prompt & Incremental Stream
    User->>UI: Submit prompt: "Generate sign-in screen"
    UI->>Main: orca.plugin.request("pen.chatSend", {...})
    Main->>Agent: {"jsonrpc":"2.0","id":3,"method":"session/prompt","params":{"sessionId":"s-7f8a91","content":"..."}}

    Agent-->>Main: {"jsonrpc":"2.0","method":"session/update","params":{"type":"agent_thought_chunk","text":"Analyzing visual layout..."}}
    Main-->>UI: streamEvent({ thinkingChunk: "Analyzing visual layout..." })
    UI->>UI: Render "Thinking..." badge with animated shimmer

    Agent-->>Main: {"jsonrpc":"2.0","method":"session/update","params":{"type":"agent_message_chunk","text":"Creating sign-in container."}}
    Main-->>UI: streamEvent({ messageChunk: "Creating sign-in container." })

    Note over Main,Agent: Phase 4: Permission Gate & Tool Call
    Agent->>Main: {"jsonrpc":"2.0","id":10,"method":"session/request_permission","params":{"tool":"execute","options":[{"kind":"allow_once"},{"kind":"reject_once"}]}}
    Main-->>UI: promptPermissionCard({ tool: "execute", args: {...} })
    UI->>User: Display "Allow edit to auth.pen?"
    User->>UI: Click "Allow Once"
    UI->>Main: grantPermission("allow_once")
    Main-->>Agent: {"jsonrpc":"2.0","id":10,"result":{"outcome":{"outcome":"selected","optionId":"allow_once"}}}

    Agent-->>Main: {"jsonrpc":"2.0","id":3,"result":{"stopReason":"end_turn"}}
    Main-->>UI: turnSettled({ workedDuration: 4 })
    UI->>UI: Render "Worked for 4s ›" header
```

### Session Resumption Protocols
Orca supports two distinct ACP resumption modes defined in `setupAcpSession`:
1. `session/load`: Reloads historical messages into the agent's memory for context retention while maintaining original state.
2. `session/resume`: Resumes an active or paused session identifier (e.g. `agy --conversation <id>`).

---

## 4. Tier 2: Claude Stream JSON Architecture

For Claude Code CLI (`claude`), Orca utilizes Anthropic's headless streaming JSON protocol.

### Execution Invocation
Orca executes Claude using dedicated argument flags:
```bash
claude -p "<sanitized_prompt>" \
  --output-format stream-json \
  --input-format json \
  --mcp-config "/path/to/orca-mcp-config.json" \
  --resume-session-at "<session_uuid>"
```

### Event Translation
Claude's NDJSON output stream is translated by `ClaudeStructuredSessionAdapter` into Orca's universal session wire:
- `assistant`: Transmuted to `agent_message_chunk`.
- `thinking`: Transmuted to `agent_thought_chunk` (rendered in the Chat UI collapsible disclosure card).
- `tool_use`: Transmuted to structured tool execution blocks.
- `tool_result`: Carries exit codes, stdout/stderr previews, and DOM/AST diffs.

---

## 5. Unified Session Wire (`SessionAdapter`)

To prevent the Chat UI and Custom Editor from writing agent-specific code, Orca routes all agents through the unified `SessionAdapter` interface (`src/main/acp/session/acp-structured-session-adapter.ts`):

```typescript
export interface StructuredAgentSessionAdapter {
  acquire(input: StructuredAgentSessionAcquireInput): Promise<AgentSessionAcquisition>
  generateText?(input: TextTaskInput): Promise<TextTaskResult>
  copyConversation?(input: CopyConversationInput): Promise<CopyConversationResult>
  supportsLocation(location: AgentSessionExecutionLocation): boolean
}
```

This ensures that whether a user selects **Antigravity**, **Claude**, or **OpenCode** in the Composer's bottom-left picker, the message timeline, status badges, collapsible thinking traces, and tool cards render identically.
