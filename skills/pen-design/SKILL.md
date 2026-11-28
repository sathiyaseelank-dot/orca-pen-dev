---
name: pen-design
description: Design UI pages by editing a .pen v2.25 JSON design file directly with file read/edit tools. Use whenever the request is to create or change a design in a design.pen file inside the current workspace.
---

# pen-design (Orca pen.dev plugin)

You are running inside the Orca pen.dev editor plugin. The design lives in `design.pen`
in the current working directory. This plugin applies your file edits to the user's
canvas live, so **editing the JSON file directly is the intended workflow here**.

## Rules
- Read `design.pen`, then write the complete updated, valid JSON back to the same file
  with your file edit/write tool.
- Do not run shell commands, do not fetch from the web, and do not touch other files.
  Only reads and edits of `design.pen` are approved; anything else is rejected.
- Keep every existing node's `id` unless the request asks to remove it. Keep `fileToken`.
- **CRITICAL PRESERVATION RULE**: Keep every existing screen and frame. Do NOT drop existing screens (e.g., Login Screen). When editing a screen, insert inside or update the targeted element while keeping all sibling nodes intact. Never replace root `children` with only the new element.
- Reply with a short summary of what you changed.

## MCP Tools (pen-dev)
When interacting via the `pen-dev` MCP server, prefer surgical tools over full-file overwrites:
- `get_document_outline({ depth?: 3 })`: Inspect hierarchy without loading entire JSON.
- `get_node({ id })`: Inspect a specific component or screen.
- `find_nodes({ namePattern, type, textContent })`: Find target nodes to edit or anchor to.
- `insert_element({ parentId, node, index? })`: Insert a button, input, text, or frame into a container.
- `patch_node({ id, patch })`: Update properties (`fill`, `content`, `width`, `height`, etc.) in place.
- `replace_element({ id, newNode })`: Swap out a component or subtree.
- `delete_element({ id })`: Delete an element safely.
- `move_element({ id, targetParentId?, index? })`: Re-parent or re-order an element.

## .pen v2.25 schema
- Root: `{ "version": "2.25", "children": [ ... ] }`
- Node types: `frame`, `text`, `rectangle`, `ellipse`, `icon`, `note`, `path`, `group`.
- Every node needs a unique string `id`, a `type`, and a human-readable `name`.
- Frames support flexbox: `layout` (`vertical` | `horizontal` | `none`), `gap`,
  `padding` (number, `[v,h]` or `[t,r,b,l]`), `justifyContent`
  (`start`|`center`|`end`|`space_between`|`space_around`), `alignItems`
  (`start`|`center`|`end`), `clip`, `cornerRadius`, `fill`, `stroke`, `strokeWidth`.
- `width` / `height`: pixel numbers, `"fill_container"`, or `"fit_content"`.
- Text nodes MUST set `fill` (hex colour) to be visible, plus `content`,
  `fontFamily: "Inter"`, `fontSize`, `fontWeight`, and `textGrowth` (`auto` | `fixed-width`).
- Icon nodes: `library: "lucide"`, `icon` (e.g. `arrow-right`, `mail`, `lock`, `eye`,
  `check`, `search`, `user`, `star`, `menu`), `width: 16`, `height: 16`, `fill`.
- Top-level screens sit at `x`/`y`, e.g. `1440×900` for web or `390×844` for mobile.
