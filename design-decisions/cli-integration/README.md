# Orca CLI Agent Integration Architecture & Design Decisions

This directory contains the comprehensive architectural documentation and technical design decisions for Orca's CLI agent integration layer, detailing how CLI AI tools (`agy`, `claude`, `opencode`, `omp`, `grok`, `cursor`, `hermes`) are spawned, orchestrated, and connected to the Chat UI and Custom Editor.

---

## Documentation Index

- [**01. CLI Agent Architecture & Protocol Tiers**](./01-cli-agent-architecture.md)
  - Architectural comparison: Structured RPC vs Terminal Scraping.
  - The three integration tiers: ACP (Agent Client Protocol), Claude Stream JSON, and TerminalHost PTY.
  - End-to-end sequence diagram from user prompt to agent thinking, tool calls, and turn settlement.
  - Universal `SessionAdapter` interface contract.

- [**02. Process Lifecycle, Environment Sanitization & Stdio IPC**](./02-process-lifecycle-and-stdio-ipc.md)
  - 5-state process lifecycle machine: Starting → Ready → ActiveTurn → Stopping → Dead.
  - Single-flight concurrency guarantee per session.
  - Timed teardown and graceful shutdown (`ACP_STOP_GRACE_MS` = 3,000 ms grace period before `SIGKILL`).
  - Environment sanitization: Stripping `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, and agent-specific tokens.
  - WSL drive mount isolation (`withoutWindowsDriveMountDirs`) preventing cross-OS execution degradation.

- [**03. Permission Gates & The Safety Ladder**](./03-permission-and-safety-gate.md)
  - Zero-Trust execution model for AI agent actions.
  - JSON-RPC `session/request_permission` handshake and resolution states.
  - The 3-tier permission ladder: Default (Ask), Full Access (Autonomous), and Read Only (Plan Mode).
  - Safe tool classification in `orca-pen-dev` (read-only AST vs mutating operations).
  - User elicitations: Interactive form pickers and URL verification.

- [**04. Model Discovery & Dialect Negotiation**](./04-model-discovery-and-options-negotiation.md)
  - Dynamic model catalog discovery policies: `session` (ephemeral probe), `initialize` (protocol handshake), and `command` (subcommand output).
  - 5-minute catalog caching (`CATALOG_SELECTION_MS`).
  - Unified 4-tier reasoning effort ladder: Low, Medium, High, Extra High.
  - Dialect handling: Go flag parsing (`-flag` vs `--flag`), turn matching keys, and mid-turn steering (`session/steer`).

- [**05. MCP Server Binding & The Plugin Bridge**](./05-mcp-server-binding-and-plugin-bridge.md)
  - Dynamic MCP server injection via `session/new` (`mcpServers` parameter).
  - Bidirectional communication bridge between `orca-pen-dev` custom editor and CLI agents.
  - 65 KB IPC limit mitigation: The Chunked Transfer Protocol (`pen.chatUploadChunk`).
  - Offline vector asset generation & CSP compliance.
