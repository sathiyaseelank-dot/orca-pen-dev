export const CHAT_STYLES = `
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
