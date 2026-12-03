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
    width: 0; opacity: 0; border-width: 0; pointer-events: none; margin-right: -8px;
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

  /* Left-panel AI chat view */
  .chat-dock {
    position: relative; width: 100%; height: 100%; flex: 1; min-height: 0;
    display: flex; flex-direction: column;
  }
  .chat-card {
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    background: transparent;
    color: var(--orca-card-foreground, #18181b);
    border: none;
    border-radius: 0;
    box-shadow: none;
    padding: 4px 8px 8px;
    display: flex; flex-direction: column; gap: 6px;
    flex: 1; min-height: 0;
  }
  .chat-handle-row { display: none; }
  .chat-history {
    display: flex; flex-direction: column; gap: 14px;
    flex: 1; min-height: 0; overflow-y: auto; padding: 4px 4px 8px;
  }
  .chat-card.expanded .chat-history { display: flex; }
  .oc-turn { display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.55; contain: paint; }
    color: color-mix(in srgb, var(--orca-foreground, #18181b) 88%, transparent); }
  .oc-faint, .oc-status, .oc-row, .oc-meta, .oc-activity { color: var(--orca-muted-foreground, #71717a); }
  .oc-user-row { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
  .oc-user-bubble {
    max-width: 80%; border-radius: 12px; padding: 8px 12px; white-space: pre-wrap; word-break: break-word;
    border: 1px solid color-mix(in srgb, var(--orca-foreground, #18181b) 7%, transparent);
    background: color-mix(in srgb, var(--orca-foreground, #18181b) 5%, transparent);
    color: var(--orca-foreground, #18181b);
  }
  .oc-status {
    display: flex; align-items: center; gap: 4px; min-height: 28px; width: 100%;
    background: none; border: none; border-bottom: 1px solid var(--orca-border, rgba(128,128,128,0.18));
    padding: 0; font: inherit; font-size: 12.5px; font-variant-numeric: tabular-nums; text-align: left; cursor: default;
  }
  .oc-status:not(.running):has(.oc-chev) { cursor: pointer; }
  .oc-status:not(.running):has(.oc-chev):hover { color: var(--orca-foreground, #18181b); }
  .oc-chev { display: inline-flex; transition: transform 0.15s; }
  .open > .oc-chev, .oc-status.open .oc-chev { transform: rotate(90deg); }
  .oc-details { display: flex; flex-direction: column; gap: 1px; }
  .oc-row {
    display: flex; align-items: center; gap: 6px; min-height: 24px; width: 100%; min-width: 0;
    background: none; border: none; padding: 1px 0; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer;
  }
  .oc-row:hover { color: var(--orca-foreground, #18181b); }
  .oc-row .oc-chev { opacity: 0; margin-left: 2px; }
  .oc-row:hover .oc-chev, .oc-row.open .oc-chev { opacity: 1; }
  .oc-ico { display: inline-flex; width: 16px; justify-content: center; flex-shrink: 0; }
  .oc-group.live .oc-sentence { color: var(--orca-foreground, #18181b); animation: oc-pulse 1.6s ease-in-out infinite; }
  @keyframes oc-pulse { 50% { opacity: 0.45; } }
  .oc-sentence { white-space: nowrap; }
  .oc-ok { display: inline-flex; opacity: 0.8; }
  .oc-ok svg { width: 12px; height: 12px; }
  .oc-failed { color: #ef4444; font-size: 11.5px; }
  .oc-latest { font-size: 11.5px; opacity: 0.8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .oc-tool-list { display: flex; flex-direction: column; padding-left: 22px; }
  .oc-tool { cursor: default; }
  .oc-tool.failed .oc-ico { color: rgba(239,68,68,0.7); }
  .oc-verb { flex-shrink: 0; }
  .oc-target { color: var(--orca-foreground, #18181b); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .oc-thought-body { max-height: 200px; overflow-y: auto; padding-left: 22px; font-size: 12px; color: var(--orca-muted-foreground, #71717a); }
  .oc-perm-card { margin: 6px 0; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--orca-border, rgba(128,128,128,0.22)); background: var(--orca-card, rgba(128,128,128,0.06)); font-size: 12.5px; }
  .oc-perm-head { display: flex; align-items: center; justify-content: space-between; font-weight: 600; gap: 8px; }
  .oc-perm-detail { margin-top: 4px; font-size: 11.5px; opacity: 0.75; font-family: monospace; white-space: pre-wrap; word-break: break-word; }
  .oc-perm-actions { display: flex; gap: 8px; margin-top: 8px; }
  .oc-perm-btn { padding: 4px 10px; border-radius: 6px; border: 1px solid var(--orca-border, rgba(128,128,128,0.25)); background: transparent; color: inherit; font-size: 12px; font-weight: 500; cursor: pointer; }
  .oc-perm-btn.allow { background: var(--orca-primary, #3186ff); color: #fff; border-color: transparent; }
  .oc-perm-btn.reject:hover { background: rgba(239,68,68,0.12); color: #ef4444; }
  .oc-perm-badge { font-size: 11px; font-weight: 500; padding: 2px 6px; border-radius: 4px; background: rgba(128,128,128,0.15); }
  .oc-activity { display: flex; align-items: center; gap: 6px; min-height: 24px; font-size: 12.5px; }
  .oc-activity-text { color: var(--orca-foreground, #18181b); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .oc-spinner {
    width: 13px; height: 13px; flex-shrink: 0; border-radius: 50%;
    border: 2px solid var(--orca-border, rgba(128,128,128,0.25)); border-top-color: var(--orca-foreground, #18181b);
    animation: spin 0.8s linear infinite;
  }
  .oc-error { color: #ef4444; background: rgba(239,68,68,0.08); padding: 6px 10px; border-radius: 10px; font-size: 12px; white-space: pre-wrap; }
  .oc-meta { display: flex; align-items: center; gap: 4px; font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .oc-user-row .oc-meta { justify-content: flex-end; }
  .oc-hover { opacity: 0; transition: opacity 0.12s; }
  .oc-user-row:hover .oc-hover, .oc-turn:hover > .oc-hover { opacity: 1; }
  .oc-icon-btn {
    width: 24px; height: 24px; border-radius: 6px; border: none; background: none; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; color: inherit;
  }
  .oc-icon-btn:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); color: var(--orca-foreground, #18181b); }
  .oc-icon-btn.ok { color: #16a34a; }
  .oc-md p { margin: 0 0 6px; }
  .oc-md p:last-child { margin-bottom: 0; }
  .oc-md h4 { margin: 8px 0 4px; font-size: 13.5px; font-weight: 600; color: var(--orca-foreground, #18181b); }
  .oc-md ul, .oc-md ol { margin: 0 0 6px; padding-left: 18px; }
  .oc-md li { margin: 2px 0; }
  .oc-md strong { font-weight: 600; }
  .oc-md code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.857em;
    border: 1px solid var(--orca-border, rgba(128,128,128,0.2)); border-radius: 4px; padding: 0 5px;
    background: color-mix(in srgb, var(--orca-foreground, #18181b) 3%, transparent);
  }
  .oc-md pre {
    margin: 4px 0 6px; padding: 8px 10px; overflow-x: auto; border-radius: 8px; font-size: 11.5px;
    border: 1px solid var(--orca-border, rgba(128,128,128,0.2));
    background: color-mix(in srgb, var(--orca-foreground, #18181b) 3%, transparent);
  }
  .oc-md pre code { border: none; background: none; padding: 0; }
  .chat-send-btn.stop { background: var(--orca-foreground, #18181b); color: var(--orca-background, #fff); }
  .chat-input-shell {
    background: var(--orca-muted, rgba(128,128,128,0.07));
    border-radius: 16px; padding: 8px 10px 6px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .chat-input {
    width: 100%; border: none; background: transparent; outline: none; resize: none;
    color: var(--orca-foreground, #18181b);
    font-family: inherit; font-size: 13px; line-height: 1.45;
    min-height: 24px; max-height: 110px;
  }
  .chat-input::placeholder { color: var(--orca-muted-foreground, #9ca3af); }
  .chat-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .chat-bar-left, .chat-bar-right {
    display: flex; align-items: center; gap: 6px;
  }
  .chat-pill-wrap { position: relative; }
  .chat-pill-btn {
    display: inline-flex; align-items: center; gap: 6px;
    border: 1px solid transparent; border-radius: 8px;
    background: transparent; color: var(--orca-muted-foreground, #52525b);
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    font-size: 13.5px; font-weight: 500; padding: 4px 8px; cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }
  .chat-pill-btn:hover {
    background: var(--orca-muted, rgba(128,128,128,0.1));
    color: var(--orca-foreground, #18181b);
  }
  .agent-dot {
    width: 7px; height: 7px; border-radius: 999px; background: #22c55e; flex-shrink: 0;
  }
  .agent-dot.offline { background: #a1a1aa; opacity: 0.45; }
  .chat-popover {
    position: absolute; bottom: calc(100% + 8px); left: 0; min-width: 220px; max-height: 280px;
    overflow-y: auto; background: var(--orca-card, #ffffff); color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.1));
    border-radius: 12px; padding: 5px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.16);
    display: none; flex-direction: column; gap: 2px; z-index: 50;
  }
  .chat-popover.right { left: auto; right: 0; min-width: 210px; }
  .chat-popover.open { display: flex; }
  .slash-commands-popover {
    position: absolute; bottom: calc(100% + 8px); left: 10px; right: 10px;
    max-height: 230px; overflow-y: auto; background: var(--orca-card, #ffffff);
    color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.12));
    border-radius: 10px; padding: 4px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.18);
    display: none; flex-direction: column; gap: 2px; z-index: 60;
  }
  .slash-commands-popover.open { display: flex; }
  .slash-item {
    border: none; background: transparent; color: inherit;
    text-align: left; padding: 7px 10px; font-size: 13px; border-radius: 6px;
    cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    transition: background 0.1s;
  }
  .slash-item:hover, .slash-item.active { background: var(--orca-muted, rgba(128,128,128,0.12)); }
  .slash-item-name { font-weight: 600; font-family: monospace; color: #2563eb; }
  .slash-item-hint { font-weight: 400; opacity: 0.55; font-size: 11.5px; margin-left: 4px; }
  .slash-item-desc { font-size: 11.5px; color: var(--orca-muted-foreground, #71717a); }
  .popover-head {
    padding: 5px 8px 3px; font-size: 10px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.05em; color: var(--orca-muted-foreground, #71717a);
  }
  .popover-item {
    border: none; background: transparent; color: inherit;
    text-align: left; padding: 6px 8px; font-size: 12px; border-radius: 7px;
    cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .popover-item:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); }
  .popover-item.active { background: rgba(59,130,246,0.12); color: #2563eb; font-weight: 500; }
  .popover-item.disabled { opacity: 0.45; }
  .model-popover { width: 290px; padding: 0; overflow: hidden; max-height: none; }
  .model-search-row {
    display: flex; align-items: center; gap: 7px; padding: 9px 11px;
    border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    color: var(--orca-muted-foreground, #71717a); flex-shrink: 0;
  }
  .model-search-input {
    width: 100%; border: none; background: transparent; outline: none;
    color: var(--orca-foreground, #18181b); font-size: 12.5px; font-family: inherit;
  }
  .model-search-input::placeholder { color: var(--orca-muted-foreground, #9ca3af); }
  .model-list {
    flex: 1; min-height: 0; overflow-y: auto; padding: 5px;
    display: flex; flex-direction: column; gap: 2px;
  }
  .model-item {
    border: 1px solid transparent; background: transparent; color: inherit;
    text-align: left; padding: 7px 9px; font-size: 13.5px; border-radius: 8px;
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    flex-shrink: 0;
  }
  .model-item:hover { background: var(--orca-muted, rgba(128,128,128,0.1)); }
  .model-item.active {
    background: var(--orca-muted, rgba(128,128,128,0.14));
    border-color: var(--orca-border, rgba(0,0,0,0.15));
    font-weight: 500;
  }
  .model-effort-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 10px; border-top: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    font-size: 11.5px; color: var(--orca-muted-foreground, #71717a); flex-shrink: 0;
  }
  .effort-pills { display: flex; align-items: center; gap: 2px; }
  .effort-btn {
    border: none; background: transparent; color: var(--orca-muted-foreground, #71717a);
    padding: 4px 8px; border-radius: 7px; font-size: 11.5px; font-weight: 500; cursor: pointer;
  }
  .effort-btn:hover { color: var(--orca-foreground, #18181b); }
  .effort-btn.active {
    background: var(--orca-muted, rgba(128,128,128,0.16));
    color: var(--orca-foreground, #18181b);
  }

  /* Unified vertical agent rail + model picker popover */
  .agent-model-popover {
    left: 0; right: auto;
    width: 300px; height: 326px; padding: 0; overflow: visible; max-height: 326px;
    flex-direction: row;
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
  }
  .agent-rail {
    width: 46px; height: 100%; flex-shrink: 0; padding: 6px 4px;
    border-right: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    overflow-y: auto;
  }
  .agent-rail-btn {
    position: relative; width: 34px; height: 34px; border-radius: 8px;
    border: none; background: transparent; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    transition: background 0.12s; flex-shrink: 0;
  }
  .agent-rail-btn:hover { background: var(--orca-muted, rgba(128,128,128,0.12)); }
  .agent-rail-btn.active {
    background: var(--orca-muted, rgba(128,128,128,0.15));
  }
  .agent-rail-btn.active::before {
    content: ''; position: absolute; left: -4px; top: 6px; bottom: 6px;
    width: 2.5px; border-radius: 2px; background: var(--orca-foreground, #18181b);
  }
  .agent-rail-btn.missing { opacity: 0.4; }
  .rail-tooltip {
    position: absolute; right: calc(100% + 8px); transform: translateY(-50%);
    background: #18181b; color: #fff; font-size: 13px; font-weight: 500;
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    padding: 5px 10px; border-radius: 7px; white-space: nowrap; pointer-events: none;
    z-index: 90; box-shadow: 0 4px 14px rgba(0,0,0,0.22); display: none;
  }
  .rail-tooltip.visible { display: block; }
  .agent-right-col {
    flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column;
  }
  .agent-col-header {
    padding: 8px 11px; border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.08));
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    font-size: 14px; font-weight: 600; flex-shrink: 0;
  }
  .mode-chip {
    border: 1px solid var(--orca-border, rgba(0,0,0,0.12));
    background: var(--orca-muted, rgba(128,128,128,0.08));
    color: var(--orca-muted-foreground, #52525b);
    border-radius: 6px; padding: 2px 7px; font-size: 10.5px; font-weight: 500; cursor: pointer;
  }
  .mode-chip:hover { color: var(--orca-foreground, #18181b); }
  .chat-send-btn {
    width: 28px; height: 28px; border-radius: 999px; border: none;
    background: var(--orca-muted, #e4e4e7);
    color: var(--orca-muted-foreground, #71717a);
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background 0.12s, color 0.12s;
  }
  .chat-send-btn.ready {
    background: var(--orca-foreground, #18181b);
    color: var(--orca-background, #ffffff);
  }
  .chat-send-btn:disabled { opacity: 0.5; cursor: default; }
  .chat-activity {
    pointer-events: auto;
    background: var(--orca-card, #ffffff); color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.1));
    border-radius: 12px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.09);
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    display: none; flex-direction: column; overflow: hidden;
  }
  .chat-activity.visible { display: flex; }
  .chat-activity-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 10px; font-size: 12.5px; font-weight: 500;
    border-bottom: 1px solid var(--orca-border, rgba(0,0,0,0.07));
  }
  .chat-activity-log {
    max-height: 110px; overflow-y: auto; padding: 6px 10px;
    font-family: ui-monospace, monospace; font-size: 11px; line-height: 1.45;
    color: var(--orca-muted-foreground, #52525b);
    display: flex; flex-direction: column; gap: 2px;
  }
  .chat-activity.minimized .chat-activity-log { display: none; }
  .chat-activity.minimized .chat-activity-head { border-bottom: none; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .chat-spinner {
    width: 14px; height: 14px; border: 2px solid var(--orca-border, rgba(128,128,128,0.25));
    border-top-color: var(--orca-foreground, #18181b); border-radius: 50%;
    animation: spin 0.7s linear infinite; display: none;
  }
  .chat-spinner.visible { display: inline-block; }
`
  document.head.appendChild(style)
}
