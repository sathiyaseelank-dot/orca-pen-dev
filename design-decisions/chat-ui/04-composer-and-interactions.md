# Chat UI Design Decisions: 04. Composer & Interaction Patterns

## Executive Summary
The Composer is the primary command deck of Native Chat. It combines multiline text editing, intelligent slash command autocompletion, multi-agent switching, thinking effort configuration, and multimodal attachment staging into a compact floating dock.

---

## 1. Anatomy of the Composer

```
┌────────────────────────────────────────────────────────────────────────┐
│ [Slash Command / Mention Popover (Floating upwards)]                   │
│  /clear       Clear conversation history                               │
│  /reset       Re-sync session state                                    │
│  /pen-design  Invoke autonomous UI redesign                            │
├────────────────────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │ [Image Chip #1 ✖] [Image Chip #2 ✖]                                │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│                                                                        │
│ Describe a design, edit, or type / for commands (@selected)…          │
│                                                                        │
├────────────────────────────────────────────────────────────────────────┤
│  (+)     [Antigravity · Gemini 3.8 Flash Med ▼]       (🎙)       ( ↑ ) │
│   │                        │                           │          │   │
│ Attach               Model & Effort                Dictation     Send │
│ Mention                  Picker                     Toggle      /Stop │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Text Area & Input Mechanics

1. **Auto-Growing Elastic Field**:
   - Minimum height: `48px` (`min-h-12`).
   - Maximum height: `calc(8lh + 0.5rem)` (~8 lines). Once exceeded, smooth internal vertical scrolling activates (`overflow-y-auto scrollbar-sleek`).
   - Line-height (`lh`): Uses modern CSS `lh` units so max-height scales proportionally with custom font size settings.
2. **IME (Input Method Editor) Safety**:
   - Uses `useImeEnterGestureOwnership` to track composition states (`compositionstart`, `compositionend`).
   - Prevents Enter key from accidentally dispatching prompts mid-composition for languages requiring IME (Japanese, Chinese, Korean).
3. **Draft Retention Across Navigation**:
   - Keyed by `draftScopeKey` (per document / conversation).
   - Unsent prompt text and attached images remain cached in `localStorage` / memory even when switching files, tabs, or panels.

---

## 3. Slash Commands Popover Architecture

1. **Trigger & Filtering**:
   - Typing `/` at the start of an empty input or line opens the popover.
   - Fuzzy filtering ranks matches based on command prefix and description.
2. **Navigation**:
   - `ArrowUp` / `ArrowDown`: Highlight next/previous command.
   - `Tab` / `Enter`: Accept highlighted command.
   - `Escape`: Dismiss popover.
3. **Execution Modes**:
   - **Immediate Commands** (e.g. `/clear`, `/reset`): Execute instantly on selection and clear the input.
   - **Prefix Commands** (e.g. `/pen-design <prompt>`): Fill input with the prefix and place the cursor ready for arguments.

---

## 4. Multi-Agent & Model Picker (`NativeChatSessionOptionPickers`)

Orca supports heterogeneous coding agents under a unified picker interface.

```
┌─────────────────────────────────────────────────────────────────────┐
│ Agent Rail │ Model & Effort Configuration                          │
├────────────┼────────────────────────────────────────────────────────┤
│ (A) Antigr │ Selected Agent: Antigravity [Mode: Canvas | Terminal] │
│ (C) Claude │                                                        │
│ (O) OpenCo │ Available Models:                                      │
│            │  ● Gemini 3.8 Flash (Low · [Med] · High)               │
│            │  ○ Gemini 4 Hydrogen (Low · Med · [High] · XHigh)      │
│            │  ○ Claude Sonnet 4.6 (Thinking)                        │
│            │  ○ GPT-OSS 120B                                        │
└────────────┴────────────────────────────────────────────────────────┘
```

### Key Sub-Components:
1. **Agent Rail (Left column)**:
   - Lists installed CLI agents (`agy`, `claude`, `opencode`).
   - Displays agent icon + tooltip with installed binary verification.
2. **Execution Mode Chip (`Canvas` vs `Terminal`)**:
   - *Canvas*: Agent runs headlessly in the background, updating the document live via MCP surgical tools.
   - *Terminal*: Launches or opens an interactive full PTY terminal tab in Orca for hands-on human-in-the-loop pairing.
3. **Effort Level Sub-Tiers**:
   - Models with variable reasoning budgets (Gemini thinking / Claude thinking) group their IDs cleanly into `Low`, `Medium`, `High`, and `Extra High`.
   - The UI displays clean base names (`Gemini 3.8 Flash Med`) instead of raw technical slugs (`gemini-3.8-flash-medium-thinking-02`).

---

## 5. Primary Action Button (`NativeChatComposerPrimaryButton`)

The primary action button toggles its iconography, color, and behavior dynamically based on system state:

| State | Icon | Styling | Action on Click |
| :--- | :--- | :--- | :--- |
| **Ready to Send** | `ArrowUp` (↑) | Primary fill (`bg-primary text-primary-foreground`) | Sends prompt (`Enter`) |
| **Empty Input** | `ArrowUp` (↑) | Disabled muted (`opacity-40 cursor-not-allowed`) | No-op |
| **Agent Working (Idle Input)** | `Square` (■) | Destructive outline (`text-rose-500 hover:bg-rose-500/10`) | Interrupts turn (`Stop`) |
| **Agent Working (Draft Typed)** | `CornerDownRight` (↵) | Primary fill (`bg-primary text-primary-foreground`) | Queues follow-up steering message |

---

## 6. Keyboard Shortcuts Matrix

| Shortcut | Context | Action |
| :--- | :--- | :--- |
| `Enter` | Inside input field | Submit prompt (when not composing IME) |
| `Shift + Enter` | Inside input field | Insert newline |
| `Cmd/Ctrl + Enter` | Inside input field | Force send / Steer in-flight agent turn |
| `Escape` | While agent is working | Stop / Interrupt turn |
| `Escape` | While popover is open | Close slash command popover |
| `ArrowUp` | At start of empty input | Recall previous submitted prompt from history |
| `Ctrl + \` / `Cmd + \` | Global in editor | Toggle Left Sidebar (Layers / Files / Variables) |
