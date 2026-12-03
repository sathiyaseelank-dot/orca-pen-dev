# Orca Chat UI Architecture & Design Decisions

This directory contains the complete technical architecture and design decision documentation for the Chat UI in Orca and the `orca-pen-dev` design editor.

## Documentation Index

- [**01. Overview & Architecture**](./01-overview-and-architecture.md)
  - Process boundaries (Renderer, Electron Main, Worker Runtimes).
  - Core component hierarchy (`NativeChatMessageList`, `NativeChatComposer`, `NativeChatWorkingStatus`).
  - Sequence diagram of turn lifecycle and optimistic updates.

- [**02. Visual Design & Design Tokens**](./02-visual-design-and-tokens.md)
  - Semantic CSS variables (`--chat-canvas`, `--chat-composer-surface`, `--chat-user-surface`).
  - Color-mix derivation and contrast standards.
  - Typography system, font scales, and tabular numbers (`tabular-nums`).
  - Geometry: 80% asymmetric message bubbles, floating docked cards, and glow states.

- [**03. Turn Lifecycle & Status**](./03-turn-lifecycle-and-status.md)
  - State machine: Idle → Submitted → Working → Settled / Interrupted / Failed.
  - Status copy (`Working for Xs`, `Worked for Xs ›`, `Interrupted after Xs ›`, `Failed after Xs`).
  - Collapsible reasoning & cognitive traces ("Thought for Xs").
  - Tool execution cards, diff summaries, and prompt preservation on error.

- [**04. Composer & Interaction Patterns**](./04-composer-and-interactions.md)
  - Auto-growing multiline input with IME composition safety.
  - Slash command popover (`/clear`, `/reset`, `/pen-design`).
  - Multi-agent rail (`agy`, `claude`, `opencode`) and effort picker (Low / Med / High / XHigh).
  - Dynamic primary button (`ArrowUp` send vs `Square` stop).
  - Complete keyboard shortcuts matrix.

- [**05. Performance & Engineering Constraints**](./05-performance-and-engineering-decisions.md)
  - 65 KB IPC limit mitigation: Chunked document transfer protocol (`pen.chatUploadChunk`).
  - Zod 4 `z.json()` strictness: Eliminating `undefined` keys (`input: Invalid input` fix).
  - Offline CSP sandboxing: Native vector graphics & SVG data URIs over external HTTP URLs.
  - Paint containment (`[contain:paint]`) and memory bounding (`MAX_TURNS`).
