# orca-pen-dev

Visual canvas viewer and editor plugin for `.pen` design files in **Stably Orca IDE**.

## Features

- **Custom Editor for `.pen` files** (`priority: "default"`, isolated frame)
- **New File Template**: **New pen.dev Design** from the `+` tab menu or Command Palette
- **Floating pen.dev UI**:
  - Collapsible **Layers**, **Variables**, **Components**, and **Document** sidebar (`Ctrl/Cmd + \`)
  - Vertical floating tool rail: Select (`V`), Rectangle (`R`), Ellipse (`O`), Frame (`F`), Text (`T`), Note (`N`), Hand (`H`), Undo/Redo, Fit
  - Right Inspector: Position, Layout, Appearance, Fill/Stroke, Typography, Component creation, and HTML + Tailwind preview
  - Rubber-band drag-to-draw, resize handles with live `W × H` pill, inline text editing, Shift+Scroll horizontal pan, Ctrl/Cmd+Scroll zoom
  - **Export SVG** & **Export PNG (2×)**
  - 3-way JSON merge by node `id` for live sync with the `pen` CLI or AI agents

## Development & Install

```bash
orca plugin validate .
orca plugin check .
orca plugin test .
orca plugin install .
```
