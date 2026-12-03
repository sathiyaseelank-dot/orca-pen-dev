# Model Discovery & Dialect Negotiation

This document describes how Orca dynamically discovers model catalogs from installed CLI agents, maps reasoning effort tiers, handles agent-specific command-line dialects, and enables mid-turn option steering.

---

## 1. Dynamic Model Discovery Architecture

Different CLI tools expose their model catalogs through different mechanisms. Hardcoding model names (e.g. `claude-3-7-sonnet`, `gemini-2.5-flash`, `gpt-4o`) leads to stale lists, broken completions, and failure to support newly released models or local models (via Ollama or vLLM).

Orca implements a three-strategy model discovery policy defined in `AcpSessionModelDiscovery`:

```mermaid
flowchart TD
    DiscoveryReq["User opens Model Picker in Chat Composer"] --> Route{"Agent Discovery Strategy"}
    
    Route -->|Session Strategy<br/>(agy, opencode2)| SpawnDisposable["Spawn Ephemeral Probe Session<br/>(acp-session-discovery.ts)"]
    Route -->|Initialize Strategy<br/>(grok, omp)| ReadInitCaps["Extract models from JSON-RPC<br/>initialize response"]
    Route -->|Command Strategy<br/>(opencode 1.x)| ExecSubcommand["Execute CLI command<br/>(e.g. opencode models --json)"]

    SpawnDisposable --> ParseCatalog["Parse Model Catalog & Quotas"]
    ReadInitCaps --> ParseCatalog
    ExecSubcommand --> ParseCatalog

    ParseCatalog --> Cache["Cache Catalog (5-minute TTL: CATALOG_SELECTION_MS)"]
    Cache --> Picker["Populate Model Dropdown in Chat UI"]
```

### Discovery Strategies:
1. **Ephemeral Session (`session`)**:
   - Used by `agy` (Antigravity) and `opencode2`.
   - Orca opens a short-lived, background ACP session in a private temporary directory, queries the agent's available models and reasoning options, and immediately terminates the session via `discardAgyListingSession`.
   - **Performance Guard**: The result is cached for 5 minutes (`CATALOG_SELECTION_MS = 300,000 ms`). Clicking the model dropdown repeatedly never spawns redundant background processes.
2. **Protocol Initialization (`initialize`)**:
   - Used by `grok` and `omp`.
   - The CLI advertises its available models directly inside the `agentCapabilities` or `models` payload returned during the standard `initialize` handshake.
3. **Subcommand Invocation (`command`)**:
   - Used by legacy CLIs (e.g., `opencode 1.x`).
   - Orca runs `opencode models --verbose` and parses the stdout JSON array.

---

## 2. Reasoning Effort & Thinking Budget Mapping

Modern foundation models support configurable reasoning effort (e.g., Anthropic Claude thinking budgets, OpenAI o1/o3 reasoning effort, Gemini thinking tokens).

Orca abstracts these into a universal 4-tier semantic ladder in the Chat UI Composer:

```
[ Antigravity · Gemini 3.8 Flash Low ▾ ]
```

| Semantic Effort Tier | Gemini / Antigravity (`agy`) | Anthropic Claude (`claude`) | OpenAI / OpenCode (`opencode`) |
| :--- | :--- | :--- | :--- |
| **Low** | `thinking: { budget: 1024 }` | `max_thinking_tokens: 1024` | `reasoning_effort: "low"` |
| **Medium (Default)** | `thinking: { budget: 4096 }` | `max_thinking_tokens: 4096` | `reasoning_effort: "medium"` |
| **High** | `thinking: { budget: 16384 }` | `max_thinking_tokens: 16384` | `reasoning_effort: "high"` |
| **Extra High (Max)** | `thinking: { budget: 32768 }` | `max_thinking_tokens: 32768` | `reasoning_effort: "max"` |

---

## 3. CLI Dialect Normalization

Different CLI agents adhere to varying argument parsing rules and option conventions:

### Dialect Differences:
- **Go Flags vs GNU Flags**:
  - `agy` is written in Go and uses the standard Go `flag` package, which accepts both single-dash `-conversation=id` and double-dash `--conversation=id`.
  - `claude` and `opencode` use standard GNU-style double-dash flags (`--session-id`).
- **History Catch-Up Matching**:
  - `grok` matches historical turns using `prompt-id`.
  - `opencode` matches turns using `user-message-id`.
  - Orca normalizes this via `AcpLaunchSpec.historyCatchUp` to ensure seamless transcript replay and session restoration.

---

## 4. Mid-Turn Steering & Live Option Updates

A critical capability of Orca's CLI integration is **mid-turn steering** (`acp-pending-steers.ts`, `writeAcpSessionOption`).

When an agent is mid-generation (e.g., producing a 200-line layout) and the user notices an immediate defect:
1. The user can type a prompt and press `Enter` without waiting for the entire response to complete.
2. Orca dispatches an out-of-band `session/steer` or `session/update_option` notification to the running CLI.
3. The CLI halts its current output plan, incorporates the user's correction, and continues generation within the same logical turn without requiring a full process restart.
