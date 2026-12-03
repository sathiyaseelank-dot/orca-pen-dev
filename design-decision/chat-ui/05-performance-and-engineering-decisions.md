# Chat UI Design Decisions: 05. Performance & Engineering Constraints

## Executive Summary
Building a responsive AI chat interface inside an Electron desktop app and isolated plugin webviews presents unique performance, memory, and sandboxing challenges. This document details the engineering decisions made to ensure low-latency responsiveness, crash resilience, and security compliance.

---

## 1. IPC Send Budget & Chunked Document Transfers

### The Problem
Orca's isolated plugin frame sandbox (`src/preload/plugins/frames/plugin-frame-guest-send-budget.ts`) enforces a strict **65 KB limit** (`64 * 1024 + 1024 bytes`) per message on `orca.plugin.request`.
When complex design files (e.g. `login.pen` at 93 KB) were transmitted in a single payload, the guest preload rejected the call immediately with:
```
{ code: 'too_large', message: 'message too large' }
```

### The Architectural Decision
1. **Payload Thresholding**:
   - If the serialized document is `< 25 KB`, it is transmitted directly in `pen.chatSend({ documentJson })`.
   - If the serialized document is `> 25 KB`, the client splits the string into 25 KB chunks and streams them via `pen.chatUploadChunk`:
     ```ts
     const CHUNK_SIZE = 25000
     const total = Math.ceil(docText.length / CHUNK_SIZE)
     for (let i = 0; i < total; i++) {
       const chunk = docText.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
       await orca.plugin.request('pen.chatUploadChunk', { uploadId, index: i, total, chunk })
     }
     ```
2. **Atomic Worker Assembly**:
   - The worker accumulates chunks in memory keyed by `uploadId`. When `pen.chatSend` arrives with matching `uploadId`, the worker re-assembles the document, writes `design.pen`, and purges the chunks.

---

## 2. JSON Purity & Zod Schema Validation

### The Problem
In Orca's host bridge (`src/main/plugins/workers/host-api/plugin-host-methods.ts`), all incoming calls to `plugin.request` validate `input` using Zod 4:
```ts
const pluginRequestParams = lazyZodSchema(() =>
  z.strictObject({
    name: pluginBridgeNameSchema,
    input: z.json().optional(),
    timeoutMs: z.number().int().min(1).max(PLUGIN_PANEL_REQUEST_MAX_TIMEOUT_MS).optional()
  })
)
```
In JavaScript, an object property set to `undefined` (e.g. `{ documentJson: undefined, uploadId: 'up-1' }`) keeps the key on the object. In Zod 4, `z.json()` strictly checks that every property is a valid JSON primitive or container. `undefined` is rejected with:
```
input: Invalid input
```

### The Architectural Decision
1. **Explicit Property Omission**:
   - Properties are never assigned `undefined`. They are conditionally appended:
     ```ts
     const payload: Record<string, unknown> = { docKey, prompt, agentId, model }
     if (directJson !== undefined) payload.documentJson = directJson
     if (uploadId !== undefined) payload.uploadId = uploadId
     ```
2. **Defensive Sanitization**:
   - Payloads are passed through `JSON.parse(JSON.stringify(payload))` prior to crossing the IPC boundary, guaranteeing 100% compliance with `z.json()`.

---

## 3. Offline Sandboxing & Content Security Policy (CSP)

### The Problem
Orca plugin frames run under an isolated sandbox with zero network permissions. When an agent inserts external web images (e.g. `https://images.unsplash.com/...`), the webview CSP blocks the request and emits:
```
warn [frame] blocked img-src https://images.unsplash.com: plugin frames have no network
```

### The Architectural Decision
1. **No External HTTP Assets**:
   - Image fills and UI graphics in `.pen` files are restricted to local or data-URI assets.
2. **System Prompt Enforcement (`worker/main.ts`)**:
   - Agents are explicitly prompted with rules instructing them to construct graphics using:
     - Inline SVG Data URIs (`data:image/svg+xml,...`)
     - Lucide vector icon library (`library: "lucide", icon: "user"`)
     - Layered CSS Gradients (linear and mesh gradients)
     - Clean SVG geometry (`path`, `rectangle`, `ellipse`)

---

## 4. Repaint & Layout Isolation (`[contain:paint]`)

### The Problem
During rapid typing in a multiline input field, the browser re-evaluates layout and paints caret blinks. In complex desktop views containing thousands of vector canvas nodes, uncontained typing causes dropped frames.

### The Architectural Decision
1. **CSS Containment**:
   - `NativeChatComposerField` sets `[contain:paint]` and `contain: layout style` on its root shell.
   - Caret blinks and text reflows are strictly isolated to the composer container, shielding the canvas stage from GPU repaint churn.
2. **Stable Callback References (`useLatestHandler`)**:
   - Editor keystroke callbacks (`onChange`, `onKeyDown`, `onPaste`) wrap latest references so sub-components (toolbar buttons, status chips) skip re-rendering on every keypress.

---

## 5. Memory Bounding & Virtualization

1. **Max Turn Cap (`MAX_TURNS = 50`)**:
   - Long-running coding sessions accumulate large transcript objects. The chat manager enforces an FIFO cap to keep memory usage under 25 MB per document.
2. **Scroll Anchoring**:
   - When the user is at the bottom of the transcript, new incoming streaming tokens automatically scroll the view (`stick-to-bottom`).
   - If the user manually scrolls up to read earlier responses, auto-scrolling instantly detaches so reading is not disrupted.
