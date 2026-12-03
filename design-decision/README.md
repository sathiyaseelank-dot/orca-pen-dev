# Orca System Architecture & Technical Design Decisions

This repository directory contains the authoritative technical design decisions and architecture specifications for Orca's **Chat UI** and **CLI Agent Integration Layer**, as implemented across the Orca core platform and the `orca-pen-dev` custom design editor.

---

## Architecture Modules

The architecture is divided into two deeply interconnected systems:

```mermaid
flowchart LR
    subgraph ChatSystem["1. Chat UI System (chat-ui/)"]
        direction TB
        Tokens["Design Tokens & Visual Surface"]
        Lifecycle["Turn Lifecycle & Status Machines"]
        Composer["Composer & Keyboard Interactions"]
        Perf["IPC Limits & Memory Bounds"]
    end

    subgraph CLISystem["2. CLI Agent Integration (cli-integration/)"]
        direction TB
        ACP["Structured ACP Engine"]
        Process["Process Lifecycle & Sanitization"]
        Security["Permission Ladder & Safety Gates"]
        MCP["Dynamic MCP Binding & Bridges"]
    end

    ChatSystem <==>|Structured Session Wire / IPC| CLISystem
```

---

### Module 1: Chat UI System (`chat-ui/`)
Covers the visual layout, interaction dynamics, performance engineering, and state machine of the chat canvas and composer in Orca and `orca-pen-dev`.

- [**01. Overview & Architecture**](./chat-ui/01-overview-and-architecture.md): Process boundaries, component hierarchy, and optimistic UI sequence flow.
- [**02. Visual Design & Design Tokens**](./chat-ui/02-visual-design-and-tokens.md): Semantic CSS tokens, color-mix contrast rules, typography, and asymmetric bubble geometry.
- [**03. Turn Lifecycle & Status**](./chat-ui/03-turn-lifecycle-and-status.md): Idle → Submitted → Working → Settled state machine, status duration copy, and collapsible thinking traces.
- [**04. Composer & Interaction Patterns**](./chat-ui/04-composer-and-interactions.md): Auto-growing multiline input, IME safety, slash commands, agent rails, and shortcuts.
- [**05. Performance & Engineering Decisions**](./chat-ui/05-performance-and-engineering-decisions.md): 65 KB IPC limit mitigation, Zod strictness, offline CSP compliance, and paint containment.
- [**Chat UI Index**](./chat-ui/README.md): Detailed index for the chat UI documentation.

---

### Module 2: CLI Agent Integration (`cli-integration/`)
Covers how external CLI coding assistants (`agy`, `claude`, `opencode`, `omp`, `grok`, `cursor`, `hermes`) are spawned, isolated, and connected over structured stdio protocols.

- [**01. CLI Agent Architecture & Protocol Tiers**](./cli-integration/01-cli-agent-architecture.md): Structured RPC vs Terminal Scraping, the 3 integration tiers, and the universal `SessionAdapter`.
- [**02. Process Lifecycle, Environment Sanitization & Stdio IPC**](./cli-integration/02-process-lifecycle-and-stdio-ipc.md): Process state machine, environment scrubbing, WSL drive isolation, and timed teardown.
- [**03. Permission Gates & The Safety Ladder**](./cli-integration/03-permission-and-safety-gate.md): Zero-Trust security model, JSON-RPC `session/request_permission`, safe tool classifiers, and form elicitations.
- [**04. Model Discovery & Dialect Negotiation**](./cli-integration/04-model-discovery-and-options-negotiation.md): Ephemeral session probing vs protocol handshake, reasoning effort mapping, and mid-turn steering.
- [**05. MCP Server Binding & The Plugin Bridge**](./cli-integration/05-mcp-server-binding-and-plugin-bridge.md): MCP tool injection, custom editor AST bridge, chunked transfer protocol, and vector asset generation.
- [**CLI Integration Index**](./cli-integration/README.md): Detailed index for the CLI agent integration documentation.
