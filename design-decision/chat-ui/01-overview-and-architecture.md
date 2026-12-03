# Chat UI Design Decisions: 01. Overview & Architecture

## Executive Summary
Orca's Native Chat is a high-performance, real-time agent interface designed for multi-model AI coding and collaborative workflow execution. It bridges terminal PTYs, structured agent protocols (ACP / ACP JSON-RPC), subagent task graphs, and interactive UI components into a unified, responsive conversational stream.

---

## 1. System Architecture & Boundaries

The Native Chat subsystem is partitioned across three core process boundaries:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Orca Renderer (Webview)                        │
│                                                                        │
│  ┌──────────────────────┐               ┌───────────────────────────┐  │
│  │ NativeChatMessageList│               │    NativeChatComposer     │  │
│  │  - Transcript Viewport│               │     - Prompt Editor       │  │
│  │  - Working Status    │               │     - Actions & Pickers   │  │
│  │  - Tool & Thought    │               │     - Attachments & Drafts│  │
│  └──────────┬───────────┘               └─────────────┬─────────────┘  │
│             │                                         │                │
└─────────────┼─────────────────────────────────────────┼────────────────┘
              │ IPC (Electron / Frame RPC)              │
┌─────────────▼─────────────────────────────────────────▼────────────────┐
│                        Orca Main Process                               │
│                                                                        │
│  - PluginPanelController & PluginHostProcess                          │
│  - Session Router (Terminal PTY vs Structured Agent Protocol)          │
│  - Agent Journal & Projection Service (Event sourcing)                 │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  │ Child Process / PTY / Sockets
┌─────────────────────────────────▼──────────────────────────────────────┐
│                    Agent Runtimes / Worker Processes                  │
│                                                                        │
│  - Antigravity (`agy acp`)      - Claude Code CLI (`claude -p`)        │
│  - OpenCode ACP                 - Pen-dev MCP Worker Server            │
└────────────────────────────────────────────────────────────────────────┘
```

### Key Architectural Layers:
1. **Renderer UI (`src/renderer/src/components/native-chat`)**:
   - Built with React, Tailwind CSS, Radix UI primitives (`Collapsible`, `Tooltip`), and Lucide icons.
   - Decoupled into two primary visual halves: the virtualized **Transcript Viewport** (showing past & active turns) and the pinned **Composer Dock** (for input, attachments, model picking, and session steering).
2. **Session Projection Layer (`conversation/projection/`)**:
   - Employs event sourcing via an immutable append-only journal (`AgentJournalRenderItem[]`).
   - Translates raw streaming tokens, thoughts, tool invocations, and terminal outputs into discrete, stable turn units (`NativeChatTranscriptSlot`).
3. **Bridge & Protocol Layer (`src/shared/native-chat/`)**:
   - Normalizes protocol differences between unstructured terminal streams (PTY escape sequences) and structured protocols (ACP JSON-RPC, Anthropic stream-json).

---

## 2. Core Component Hierarchy

The Native Chat screen is organized hierarchically as follows:

```
NativeChatPane / TerminalPaneNativeChatPortal
 │
 ├── NativeChatTranscriptViewport (Scroll container)
 │    │
 │    ├── NativeChatMessageRail (Left navigation outline for long threads)
 │    ├── NativeChatOlderHistoryRow (Autoloading older turns trigger)
 │    │
 │    └── NativeChatMessageList (Virtualized list of message units)
 │         │
 │         ├── NativeChatUserMessageRow
 │         │    └── NativeChatUserBubble (Right-aligned user prompt container)
 │         │
 │         ├── NativeChatWorkingStatus
 │         │    ├── BotAvatarTile (Agent avatar & badge)
 │         │    ├── Status Label ("Working for 4s" / "Worked for 12s ›")
 │         │    └── Elapsed Timer (tabular-nums tick prevention)
 │         │
 │         ├── NativeChatReasoningRow (Collapsible thought / reasoning disclosure)
 │         │    ├── Brain Icon & Headline ("Thought for 3s")
 │         │    └── NativeChatReasoningBody (Markdown streaming surface)
 │         │
 │         ├── NativeChatToolRunMemberList (Tool execution blocks)
 │         │    ├── ToolRunRow (Execution badge, command, target path)
 │         │    └── ToolOutputDisclosure (Diff summary / output payload)
 │         │
 │         ├── NativeChatAgentMessageCard
 │         │    └── Markdown Rendered Response (Codeblocks, syntax highlighting)
 │         │
 │         └── NativeChatAwaitingInputRow (Interactive decision gates / user questions)
 │
 └── NativeChatComposer (Bottom docked floating container)
      │
      ├── NativeChatImageAttachmentPreview (Preview chips with remove controls)
      ├── NativeChatPromptEditor (Auto-resizing text surface with IME protection)
      │
      └── NativeChatComposerActions (Bottom control toolbar)
           ├── NativeChatAttachButton (+)
           ├── NativeChatSessionOptionPickers (Agent, Model, Effort selector)
           ├── NativeChatDictationButton (Microphone toggle)
           ├── NativeChatContextUsageRing (Context window fill gauge)
           └── NativeChatComposerPrimaryButton (Send ArrowUp / Stop Square)
```

---

## 3. Data Flow & Turn Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Composer as NativeChatComposer
    participant Journal as Projection Journal
    participant Host as Orca Host / Worker
    participant Agent as AI Agent (ACP / Claude)

    User->>Composer: Types prompt & hits Enter
    Composer->>Journal: Create optimistic UserTurn & clear input
    Composer->>Host: Dispatch RPC (`pen.chatSend` / PTY write)
    Host->>Agent: Spawn process / Send JSON-RPC prompt
    Note over Host,Agent: Agent starts reasoning & tool calls
    Agent-->>Host: `session/update` (thought chunk)
    Host-->>Journal: Stream thinking text
    Journal-->>User: Render live "Working for Xs" clock + thoughts
    Agent-->>Host: `session/update` (tool_call: edit / patch)
    Host-->>Journal: Record tool run (pending -> running -> completed)
    Journal-->>User: Update tool row with target file & status
    Agent-->>Host: `session/update` (text chunk / completion)
    Host-->>Journal: Append markdown response & compute duration
    Journal-->>User: Transition status to "Worked for Xs ›" (settled)
```

---

## 4. Key Architectural Decisions

1. **Strict Separation of Input vs History**:
   - The composer never blocks on background execution. The user can prepare drafts, attach images, or inspect slash commands even while a background agent is working.
2. **Event-Sourced Transcript Projections**:
   - Transcripts are rendered from immutable journal items rather than mutable chat state. Reconnects, crashes, or reloads re-hydrate the exact visual layout without drift.
3. **Optimistic Turn Admission**:
   - User messages appear in the transcript instantly with a temporary ID (`local-*`), preventing perceived latency while IPC payloads and process spawns settle.
4. **Isolated Frame Sandboxing**:
   - In plugins and custom editors (`orca-pen-dev`), chat frames run in isolated sandboxes communicating over budgeted IPC (`orca.plugin.request`), preventing direct DOM/process tampering.
