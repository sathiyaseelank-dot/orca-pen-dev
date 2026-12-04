import { CHAT_STYLES } from './chat-styles'

export function injectEditorStyles(): void {
  if (document.getElementById("orca-pen-dev-styles")) return
  const style = document.createElement("style")
  style.id = "orca-pen-dev-styles"
  style.textContent = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif;
    background: var(--orca-muted, #f5f5f5);
    color: var(--orca-foreground, #18181b);
    user-select: none;
  }
  .app {
    position: relative; width: 100%; height: 100vh; overflow: hidden;
  }

  /* Full-bleed infinite canvas */
  .viewport {
    position: absolute; inset: 0; overflow: hidden;
    background-color: var(--orca-muted, #f4f4f5);
    background-image: radial-gradient(circle, rgba(128,128,128,0.22) 1px, transparent 1px);
    background-size: 20px 20px;
    cursor: default;
  }
  .viewport.tool-hand, .viewport.panning { cursor: grab; }
  .viewport.panning { cursor: grabbing; }
  .viewport.tool-create { cursor: crosshair; }

  .stage { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
  .pen-node { box-sizing: border-box; outline: 1px solid transparent; transition: outline-color 0.08s; }
  .pen-node:hover { outline: 1px solid rgba(99,102,241,0.55); }
  .pen-node.selected { outline: 2px solid #6366f1 !important; }
  .pen-root-label {
    position: absolute; top: -20px; left: 0; font-size: 11px; font-weight: 500;
    color: var(--orca-muted-foreground, #71717a); white-space: nowrap; pointer-events: none;
  }
  .pen-resize-handle {
    position: absolute; width: 8px; height: 8px; background: #fff;
    border: 1.5px solid #3b82f6; border-radius: 2px; z-index: 50;
  }
  .pen-node.selected { outline: 2px solid #3b82f6 !important; }
  .draw-marquee {
    position: absolute; border: 1.5px solid #3b82f6;
    background: rgba(59,130,246,0.12); pointer-events: none; z-index: 60;
  }
  .pen-dim-badge {
    position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%);
    background: #3b82f6; color: #fff; font-size: 10px; font-weight: 600;
    padding: 2px 6px; border-radius: 4px; white-space: nowrap; pointer-events: none;
    box-shadow: 0 2px 6px rgba(59,130,246,0.35); z-index: 55;
  }
  .handle-nw { top: -4px; left: -4px; cursor: nwse-resize; }
  .handle-ne { top: -4px; right: -4px; cursor: nesw-resize; }
  .handle-sw { bottom: -4px; left: -4px; cursor: nesw-resize; }
  .handle-se { bottom: -4px; right: -4px; cursor: nwse-resize; }

  /* Floating left dock: card + vertical tool pill */
  .left-dock {
    position: absolute; top: 10px; left: 10px; bottom: 10px;
    display: flex; align-items: flex-start; gap: 8px;
    pointer-events: none; z-index: 20;
  }
  .floating-card {
    background: var(--orca-card, #ffffff);
    color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    border-radius: 14px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.05);
    pointer-events: auto;
    display: flex; flex-direction: column; overflow: hidden;
  }
  .panel-left {
    position: relative; width: 248px; height: 100%;
    transition: width 0.16s ease, opacity 0.14s ease, margin 0.16s ease;
  }
  .panel-left.resizing { transition: none; }
  .panel-left-resizer {
    position: absolute; top: 0; right: 0; width: 5px; height: 100%;
    cursor: ew-resize; z-index: 10;
  }
  .panel-left-resizer:hover, .panel-left.resizing .panel-left-resizer {
    background: var(--orca-primary, rgba(49, 134, 255, 0.35));
  }
  .panel-left.collapsed {
    width: 0 !important; opacity: 0; border-width: 0; pointer-events: none; margin-right: -8px;
  }
  .left-tabs {
    display: flex; align-items: center; justify-content: flex-end; gap: 4px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.06));
  }
  .tab-icon-btn {
    width: 30px; height: 30px; border-radius: 8px; border: none;
    background: transparent; color: var(--orca-muted-foreground, #71717a);
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background 0.12s, color 0.12s;
  }
  .tab-icon-btn:hover { background: var(--orca-muted, rgba(128,128,128,0.1)); color: var(--orca-foreground, #18181b); }
  .tab-icon-btn.active {
    background: var(--orca-muted, rgba(128,128,128,0.14));
    color: var(--orca-foreground, #18181b);
  }
  .left-section-title {
    padding: 10px 14px; font-size: 13px; font-weight: 500;
    color: var(--orca-foreground, #18181b);
    border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.06));
    display: flex; align-items: center; justify-content: space-between;
  }
  .tree-list { flex: 1; overflow-y: auto; padding: 6px 0; }
  .tree-row {
    display: flex; align-items: center; gap: 6px; padding: 5px 10px;
    font-size: 12.5px; cursor: pointer; white-space: nowrap;
    color: var(--orca-foreground, #18181b);
  }
  .tree-row:hover { background: var(--orca-muted, rgba(128,128,128,0.08)); }
  .tree-row.selected {
    background: rgba(59,130,246,0.14);
    color: #2563eb;
    font-weight: 500;
  }
  .tree-chevron {
    width: 14px; height: 14px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 10px; opacity: 0.6; flex-shrink: 0; border-radius: 3px;
  }
  .tree-chevron:hover { background: rgba(128,128,128,0.2); opacity: 1; }
  .tree-icon {
    width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center;
    opacity: 0.78; flex-shrink: 0;
  }
  .tree-name { overflow: hidden; text-overflow: ellipsis; flex: 1; }

  /* Floating vertical tool rail */
  .tool-rail {
    display: flex; flex-direction: column; align-items: center; gap: 8px;
    margin-top: 48px; pointer-events: auto;
  }
  .circle-btn {
    width: 34px; height: 34px; border-radius: 999px;
    background: var(--orca-card, #ffffff);
    color: var(--orca-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    box-shadow: 0 2px 10px rgba(0,0,0,0.08);
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background 0.12s, transform 0.1s;
  }
  .circle-btn:hover { background: var(--orca-muted, #f4f4f5); }
  .tool-pill {
    display: flex; flex-direction: column; align-items: center; gap: 3px;
    padding: 5px 4px; border-radius: 999px;
    background: var(--orca-card, #ffffff);
    color: var(--orca-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    box-shadow: 0 4px 18px rgba(0,0,0,0.09);
  }
  .rail-btn {
    width: 30px; height: 30px; border-radius: 999px; border: none;
    background: transparent; color: var(--orca-muted-foreground, #52525b);
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background 0.12s, color 0.12s;
  }
  .rail-btn:hover:not(:disabled) {
    background: var(--orca-muted, rgba(128,128,128,0.12));
    color: var(--orca-foreground, #18181b);
  }
  .rail-btn:disabled { opacity: 0.35; cursor: default; }
  .rail-btn.active {
    background: var(--orca-muted, rgba(128,128,128,0.16));
    color: var(--orca-foreground, #18181b);
    box-shadow: inset 0 0 0 1px var(--orca-border, rgba(0,0,0,0.1));
  }
  .rail-sep { width: 18px; height: 1px; background: var(--orca-border, rgba(0,0,0,0.08)); margin: 2px 0; }

  /* More menu popover */
  .more-menu {
    position: absolute; left: 44px; bottom: 0; min-width: 170px;
    background: var(--orca-card, #ffffff); color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.1));
    border-radius: 10px; padding: 4px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.14);
    display: none; flex-direction: column; z-index: 40;
  }
  .more-menu.open { display: flex; }
  .menu-item {
    border: none; background: transparent; color: inherit;
    text-align: left; padding: 7px 10px; font-size: 12px; border-radius: 6px;
    cursor: pointer; display: flex; justify-content: space-between; align-items: center;
  }
  .menu-item:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); }

  /* Floating right inspector */
  .right-dock {
    position: absolute; top: 10px; right: 10px; bottom: 10px;
    display: flex; align-items: flex-start; gap: 8px;
    pointer-events: none; z-index: 20;
  }
  .panel-right {
    width: 264px; height: 100%;
    transition: width 0.16s ease, opacity 0.14s ease;
  }
  .panel-right.collapsed {
    width: 0; opacity: 0; border-width: 0; pointer-events: none;
  }
  .right-expand-btn {
    position: absolute; top: 10px; right: 10px; z-index: 21;
    display: none;
  }
  .right-expand-btn.visible { display: inline-flex; }
  .props-body { padding: 10px 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
  .prop-section { display: flex; flex-direction: column; gap: 7px; padding-bottom: 10px; border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.06)); }
  .prop-section:last-child { border-bottom: none; padding-bottom: 4px; }
  .prop-section-head { display: flex; align-items: center; justify-content: space-between; }
  .prop-section-title { font-size: 11px; font-weight: 500; color: var(--orca-foreground, #18181b); }
  .prop-sublabel { font-size: 10.5px; color: var(--orca-muted-foreground, #71717a); }
  .prop-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .pill-input-wrap {
    display: flex; align-items: center; gap: 5px;
    background: var(--orca-muted, rgba(128,128,128,0.08));
    border: 1px solid transparent; border-radius: 7px; padding: 4px 7px;
  }
  .pill-input-wrap:focus-within { border-color: #3b82f6; background: var(--orca-card, #fff); }
  .pill-prefix { font-size: 10.5px; color: var(--orca-muted-foreground, #71717a); flex-shrink: 0; font-weight: 500; }
  .pill-input {
    width: 100%; min-width: 0; border: none; background: transparent;
    color: var(--orca-foreground, #18181b); font-size: 12px; outline: none;
  }
  .prop-field { display: flex; flex-direction: column; gap: 3px; }
  .prop-field label { font-size: 10px; color: var(--orca-muted-foreground, #71717a); }
  .prop-input, .prop-select, .prop-textarea {
    width: 100%; background: var(--orca-muted, rgba(128,128,128,0.08));
    border: 1px solid transparent;
    border-radius: 7px; color: var(--orca-foreground, #18181b);
    padding: 5px 8px; font-size: 12px; outline: none;
  }
  .prop-select option {
    background: var(--orca-card, #ffffff);
    color: var(--orca-card-foreground, #18181b);
  }
  .prop-input:focus, .prop-select:focus, .prop-textarea:focus { border-color: #3b82f6; }
  .prop-textarea { resize: vertical; min-height: 48px; font-family: inherit; }
  .fill-row {
    display: flex; align-items: center; gap: 6px;
    background: var(--orca-muted, rgba(128,128,128,0.08));
    border-radius: 7px; padding: 4px 6px;
  }
  .color-swatch { width: 18px; height: 18px; padding: 0; border: 1px solid var(--orca-border, rgba(128,128,128,0.25)); border-radius: 4px; background: none; cursor: pointer; flex-shrink: 0; }
  .icon-btn-sm {
    border: none; background: transparent; color: var(--orca-muted-foreground, #71717a);
    width: 22px; height: 22px; border-radius: 5px; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .icon-btn-sm:hover { background: var(--orca-muted, rgba(128,128,128,0.14)); color: var(--orca-foreground, #18181b); }
  .code-preview {
    font-family: ui-monospace, monospace; font-size: 10.5px; line-height: 1.45;
    background: var(--orca-muted, rgba(128,128,128,0.08)); border-radius: 7px;
    padding: 7px 8px; white-space: pre-wrap; word-break: break-all; max-height: 90px; overflow-y: auto;
    color: var(--orca-muted-foreground, #52525b);
  }
  .btn-flat {
    border: 1px solid var(--orca-border, rgba(128,128,128,0.2));
    background: transparent; color: inherit; border-radius: 6px;
    padding: 5px 8px; font-size: 11px; cursor: pointer;
  }
  .btn-flat:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); }
  .seg-group {
    display: flex; background: var(--orca-muted, rgba(128,128,128,0.08));
    border-radius: 6px; padding: 2px; gap: 2px;
  }
  .seg-btn {
    flex: 1; border: none; background: transparent; color: var(--orca-muted-foreground, #71717a);
    border-radius: 4px; padding: 4px 0; font-size: 11px; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .seg-btn:hover { color: var(--orca-foreground, #18181b); }
  .seg-btn.active {
    background: var(--orca-card, #ffffff); color: var(--orca-foreground, #18181b);
    box-shadow: 0 1px 2px rgba(0,0,0,0.08);
  }
  .check-row { display: flex; align-items: center; gap: 5px; font-size: 11px; color: var(--orca-muted-foreground, #71717a); cursor: pointer; }
  .check-row input { accent-color: #3b82f6; cursor: pointer; }

  /* Floating bottom-right zoom pill (sits beside right inspector) */
  .zoom-pill {
    position: absolute; right: 286px; bottom: 12px; z-index: 20;
    display: flex; align-items: center; gap: 2px; padding: 3px 6px;
    border-radius: 999px;
    background: var(--orca-card, #ffffff); color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    box-shadow: 0 2px 10px rgba(0,0,0,0.08);
    font-size: 11px;
    transition: right 0.16s ease;
  }
  .zoom-pill.right-collapsed { right: 14px; }
  .zoom-pill button {
    border: none; background: transparent; color: inherit; cursor: pointer;
    padding: 3px 6px; border-radius: 999px; font-size: 11px;
  }
  .zoom-pill button:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); }
  .status-toast {
    position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%);
    background: var(--orca-card, #ffffff); color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.1));
    padding: 5px 12px; border-radius: 999px; font-size: 11px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.1); z-index: 30;
    opacity: 0; pointer-events: none; transition: opacity 0.2s;
  }
  .status-toast.visible { opacity: 1; }
  .error-banner {
    position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
    background: #991b1b; color: #fee2e2; padding: 8px 14px; border-radius: 8px;
    font-size: 12px; z-index: 40; box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }

${CHAT_STYLES}
`
  document.head.appendChild(style)
}
