# Chat UI Design Decisions: 03. Turn Lifecycle & Status

## Executive Summary
Orca's conversational model is strictly turn-based. Each turn begins with a user intent and progresses through synchronous or asynchronous execution states before settling. This document specifies the lifecycle states, duration metrics, reasoning disclosures, and tool execution feedback patterns.

---

## 1. Turn State Machine

```
                   ┌──────────────────────────────────────┐
                   │             [1. IDLE]                │
                   └──────────────────┬───────────────────┘
                                      │ User prompt sent
                                      ▼
                   ┌──────────────────────────────────────┐
                   │            [2. SUBMITTED]            │
                   │  - Optimistic prompt added to view   │
                   │  - "Starting…" activity pill         │
                   └──────────────────┬───────────────────┘
                                      │ Agent begins turn
                                      ▼
                   ┌──────────────────────────────────────┐
                   │            [3. WORKING]              │
                   │  - Status: "Working for {0s}…"       │
                   │  - Live streaming thoughts           │
                   │  - In-flight tool executions         │
                   └──────────┬───────────────┬───────────┘
          Agent finishes turn │               │ User clicks Stop
                              │               │ (or Escape)
                              ▼               ▼
      ┌─────────────────────────────┐   ┌─────────────────────────────┐
      │         [4. SETTLED]        │   │       [5. INTERRUPTED]      │
      │ - Status: "Worked for {Xs} ›"│   │ - Status:                   │
      │ - Clickable collapse chevron│   │   "Interrupted after {Xs} ›"│
      │ - Final markdown response   │   │ - Partial outputs preserved │
      └─────────────────────────────┘   └─────────────────────────────┘
                              ▲
                              │ Process error / exception
                              │
                ┌─────────────┴───────────────┐
                │         [6. FAILED]         │
                │ - Status: "Failed after {Xs}"│
                │ - Red error banner & detail │
                │ - Prompt preserved in input │
                └─────────────────────────────┘
```

---

## 2. Status Row Specification (`NativeChatWorkingStatus`)

The status row separates the user prompt bubble from the assistant's work stream. It acts as both a live clock during generation and an interactive disclosure toggle after completion.

### Status Copy & States

| Status Key | Copy Template | Trigger / Condition | Visual Behavior |
| :--- | :--- | :--- | :--- |
| `workingFor` | `Working for {duration}` | Turn is actively streaming | Plain text, active tabular clock, no chevron |
| `workedFor` | `Worked for {duration} ›` | Turn finished successfully | Interactive button, rotates chevron 90° on expand |
| `interruptedAfter` | `Interrupted after {duration} ›` | User clicked Stop or hit Esc | Interactive button, muted status |
| `failedAfter` | `Failed after {duration}` | Process exited with error | Red highlight text, non-collapsible |

### Live Clock Optimization
- Implemented with `useNativeChatElapsedSeconds`.
- CSS rule: `tabular-nums` prevents the status line from jittering horizontally as the second counter increments (`1s`, `2s`, `10s`, `1m 02s`).

---

## 3. Reasoning & Thought Disclosure (`NativeChatReasoningRow`)

Modern reasoning models (such as Gemini 3.8 Flash Thinking, Claude 4.6 Thinking, and GPT-OSS) emit step-by-step cognitive traces before taking actions or writing code.

### Visual & Interactive Rules:
1. **Collapsible Container**:
   - Closed by default when turns settle to keep transcripts uncluttered.
   - Header displays: Brain icon (`NativeChatToolRunIcon`) + headline (`"Thought for 4s"` or `"Reasoning"`) + chevron.
2. **Streaming Transparency**:
   - While streaming, thoughts appear live inside the open disclosure with an animated typing reveal.
3. **Typography**:
   - Rendered in slightly reduced font size (`12.5px`, `text-chat-foreground-faint`), indented 12px with a subtle left vertical rule (`border-l border-border/50`).
   - Distinct from final answer markdown to prevent confusing internal thoughts with code specifications.

---

## 4. Tool Execution Stream (`NativeChatToolRunMemberList`)

Agents invoke tools (file edits, outline scans, terminal executions) during their turn. Tool rows communicate safety, progress, and outcomes without overwhelming the conversation.

### Tool Card Components:
1. **Header Row**:
   - **Verb Badge**: `Read`, `Edited`, `Created`, `Deleted`, `Command`.
   - **Target Detail**: File basename (e.g. `login.pen`, `package.json`) or truncated shell command (`ls -la...`).
   - **Status Icon**:
     - *Pending*: Hollow circle (`text-muted-foreground`).
     - *Running*: Rotating spinner or pulsing dot.
     - *Completed*: Green checkmark (`text-emerald-500`).
     - *Failed*: Red cross (`text-rose-500`).
2. **Output Disclosure**:
   - Compact diff summary (+12 / -4 lines).
   - Expandable on click to view full command stdout or JSON-RPC tool result.

---

## 5. Error Handling & Recovery

1. **Preserving Prompt on Failure**:
   - If an RPC fails (e.g., `input: Invalid input` or network error), the prompt string is restored to the input box so the user never loses their typed instructions.
2. **Stuck Turn Recovery**:
   - Slash commands like `/clear` and `/reset` are parsed *before* checking `isWorking` / `chatBusy`, allowing users to unstick locked agent sessions without reloading Orca.
3. **Cancellation (`pen.chatCancel`)**:
   - Clicking the Stop button aborts in-flight child processes (`kill SIGINT`) and immediately marks the turn as `interruptedAfter`.
