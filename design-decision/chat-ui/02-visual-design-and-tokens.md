# Chat UI Design Decisions: 02. Visual Design & Design Tokens

## Executive Summary
Orca's Native Chat employs a subtle, high-contrast visual design language engineered for readability, reduced eye strain during extended coding sessions, and clean hierarchy separation between human intent, agent reasoning, tool execution, and code output.

---

## 1. Color System & Semantic CSS Tokens

Orca defines semantic chat tokens in `src/renderer/src/assets/main.css` using modern CSS `color-mix(in srgb, ...)` functions. This ensures automatic adaptation to light, dark, and custom terminal color schemes without hardcoding hex values in component templates.

### Primary Color Tokens

| CSS Variable | Role & Usage | Light Mode Equivalent | Dark Mode Equivalent |
| :--- | :--- | :--- | :--- |
| `--chat-canvas` | Base background behind all chat rows | `#FFFFFF` | `#111216` |
| `--chat-pane` | Background for full-bleed transcript strips | `#F9FAFB` | `#14151B` |
| `--chat-sheet` | Raised layer for subagent sheets & side panels | `#F3F4F6` | `#1C1D24` |
| `--chat-foreground` | Standard assistant narrative body text | `#374151` (88% mix) | `#D1D5DB` (88% mix) |
| `--chat-foreground-strong` | High-emphasis headers, active tools, bold text | `#111827` (100% mix) | `#F9FAFB` (100% mix) |
| `--chat-foreground-faint` | Metadata, timestamps, status bars, icons | `#6B7280` (55% mix) | `#9CA3AF` (55% mix) |
| `--chat-user-surface` | Background fill for user prompt bubble | `#F3F4F6` (light gray) | `#232530` (elevated dark) |
| `--chat-user-border` | Outline border around user prompt bubble | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.08)` |
| `--chat-composer-surface` | Background for floating input dock | `#FFFFFF` / `#F9FAFB` | `#181920` |
| `--chat-composer-border` | Border outlining floating input dock | `rgba(0,0,0,0.12)` | `rgba(255,255,255,0.12)` |
| `--chat-code-surface` | Background for codeblocks and diffs | `#F8F9FA` | `#0E0F13` |
| `--chat-code-border` | Border enclosing codeblocks | `rgba(0,0,0,0.06)` | `rgba(255,255,255,0.07)` |

### Token Derivation Formula
```css
--chat-foreground: color-mix(
  in srgb,
  var(--chat-source-foreground) var(--chat-foreground-mix, 88%),
  var(--chat-canvas)
);

--chat-composer-surface: color-mix(
  in srgb,
  var(--chat-source-foreground) var(--chat-composer-mix),
  var(--chat-composer-base)
);
```

---

## 2. Typography & Text Hierarchy

The typography system is tuned for high legibility across diverse screen pixel densities:

```
┌───────────────────────────────────────────────────────────────┐
│ Header / Screen Title: 14px Semi-Bold (text-sm font-semibold) │
│                                                               │
│ User Prompt: 14px Regular (text-sm leading-relaxed)           │
│                                                               │
│ Status Line: 13px Tabular Numbers (text-xs tabular-nums)      │
│                                                               │
│ Reasoning / Thought: 12.5px Italic / Faint (text-xs text-faint│
│                                                               │
│ Code Snippet: 12px Mono (font-mono text-xs leading-normal)    │
│                                                               │
│ Micro Metadata / Badges: 10px-11px (text-2xs font-medium)     │
└───────────────────────────────────────────────────────────────┘
```

- **Font Family**:
  - Primary UI: `-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif`
  - Code & Commands: `'JetBrains Mono', 'Fira Code', Menlo, Monaco, Consolas, monospace`
- **Tabular Numbers (`tabular-nums`)**:
  - Mandatory on all elapsed timers (`NativeChatWorkingStatus`, `00:04`) so changing digits do not cause horizontal layout reflow each second.

---

## 3. Spatial Geometry & Sizing Constraints

1. **User Message Bubble**:
   - `max-width: 80%` (never spans full container width; leaves 20% negative space on the left to emphasize asymmetry and distinguish user from assistant).
   - `border-radius: 12px` (`rounded-xl`).
   - `padding: 10px 14px` (`px-3.5 py-2.5`).
   - Aligned to the right margin (`margin-left: auto`).
2. **Assistant Response Rows**:
   - Spans `100%` width for full codeblock width utilization.
   - Left gutter aligned with agent avatar and status chips (`padding-left: 0`).
3. **Floating Composer Dock**:
   - `border-radius: 12px` (`rounded-xl`).
   - Pinned to the bottom viewport with an 8px margin and `box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08)`.
   - `max-height: calc(8lh + 0.5rem)`: Auto-expands up to 8 lines of text before vertical scrolling kicks in, preventing the input box from monopolizing the entire screen.
4. **CSS Containment (`[contain:paint]`)**:
   - Applied to `NativeChatComposerField` to contain blinking caret repaints exclusively inside the composer subtree, preventing whole-window GPU invalidations.

---

## 4. Visual States & Micro-Interactions

### Glow & Focus States
- When focused or receiving focus transitions, the composer applies `.native-chat-composer-glow`:
  ```css
  box-shadow: 0 0 0 1px var(--chat-composer-border), 0 0 12px rgba(99, 102, 241, 0.18);
  ```

### Tool Execution Badges
- Pending / Running: subtle pulsing badge or spinner with amber/blue accent (`border-blue-500/20 bg-blue-500/10`).
- Completed: muted check badge (`text-emerald-500`).
- Failed / Error: high-visibility red pill (`border-red-500/30 bg-red-500/10 text-red-500`).
