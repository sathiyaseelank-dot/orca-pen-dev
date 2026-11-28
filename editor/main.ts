import { createChatBox, type ChatBoxHandle } from './chat-box'
import {
  cloneNodeWithNewIds,
  countNodes,
  createEmptyPenDocument,
  deleteNodeInTree,
  findNodeById,
  findParentOf,
  genId,
  insertNodeInTree,
  parsePenDocument,
  serializePenDocument,
  updateNodeInTree,
  type PenDocument,
  type PenNode,
  type ThemeMap
} from './pen-model'
import { exportStageToSvg, extractPrimaryFillColor, renderDocumentToCanvas } from './renderer'
import { start } from './sync'

type ToolMode = 'select' | 'hand' | 'frame' | 'rectangle' | 'ellipse' | 'text' | 'note'
type LeftTab = 'layers' | 'variables' | 'components' | 'document' | 'files'

const TOOL_ICONS = {
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  files: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  sidebar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><path d="M9 3v18"/></svg>',
  select: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 4 7.07 17 2.51-7.39L21 11.07z"/></svg>',
  rectangle: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="16" x="4" y="4" rx="2"/></svg>',
  ellipse: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>',
  frame: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="8" y2="8"/><line x1="4" x2="20" y1="16" y2="16"/><line x1="8" x2="8" y1="4" y2="20"/><line x1="16" x2="16" y1="4" y2="20"/></svg>',
  text: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/></svg>',
  note: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/></svg>',
  hand: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>',
  undo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
  redo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>',
  fit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="M9 21H3v-6"/><path d="m3 21 7-7"/><path d="M3 9V3h6"/><path d="m3 3 7 7"/><path d="M21 15v6h-6"/><path d="m21 21-7-7"/></svg>',
  more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
  layers: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>',
  variables: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg>',
  components: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 8.5 9 12l-3.5 3.5L2 12l3.5-3.5Z"/><path d="m12 2 3.5 3.5L12 9 8.5 5.5 12 2Z"/><path d="M18.5 8.5 22 12l-3.5 3.5L15 12l3.5-3.5Z"/><path d="m12 15 3.5 3.5L12 22l-3.5-3.5L12 15Z"/></svg>',
  assets: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></svg>',
  sliders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="21" y2="21"/><line x1="4" x2="20" y1="14" y2="14"/><line x1="4" x2="20" y1="7" y2="7"/></svg>'
}

const NODE_ICONS: Record<string, string> = {
  frame: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="9" x2="9" y1="4" y2="20"/><line x1="15" x2="15" y1="4" y2="20"/></svg>',
  variants: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5.5 8.5 9 12l-3.5 3.5L2 12l3.5-3.5Z"/><path d="m12 2 3.5 3.5L12 9 8.5 5.5 12 2Z"/><path d="M18.5 8.5 22 12l-3.5 3.5L15 12l3.5-3.5Z"/><path d="m12 15 3.5 3.5L12 22l-3.5-3.5L12 15Z"/></svg>',
  group: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2"><rect width="14" height="14" x="5" y="5" rx="3"/></svg>',
  rectangle: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect width="14" height="14" x="5" y="5" rx="3"/></svg>',
  ellipse: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="7"/></svg>',
  polygon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 4 20 9.5 17 19 7 19 4 9.5"/></svg>',
  path: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect width="14" height="14" x="5" y="5" rx="3"/></svg>',
  text: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 7 5 5 19 5 19 7"/><line x1="9.5" x2="14.5" y1="19" y2="19"/><line x1="12" x2="12" y1="5" y2="19"/></svg>',
  note: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M15 4v4a2 2 0 0 0 2 2h3"/></svg>',
  icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 3 14.9 8.8 21 9.7 16.5 14 17.6 20 12 17.2 6.4 20 7.5 14 3 9.7 9.1 8.8 12 3"/></svg>',
  browser: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M4 12h16"/></svg>',
  script: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3 4 14h8l-1 7 9-11h-8l1-7z"/></svg>',
  ref: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect width="11" height="11" x="6.5" y="6.5" rx="2" transform="rotate(45 12 12)"/></svg>'
}

const CHEVRON_RIGHT = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'
const CHEVRON_DOWN = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'

const style = document.createElement('style')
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
    width: 248px; height: 100%;
    transition: width 0.16s ease, opacity 0.14s ease, margin 0.16s ease;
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

  /* Bottom floating AI chat card (expandable like Image #1) */
  .chat-dock {
    position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%);
    width: min(560px, calc(100% - 620px)); min-width: 340px;
    z-index: 25; display: flex; flex-direction: column;
    pointer-events: none;
  }
  .chat-card {
    pointer-events: auto;
    font-family: 'Calibri', 'Carlito', 'Segoe UI', system-ui, sans-serif;
    background: var(--orca-card, #ffffff);
    color: var(--orca-card-foreground, #18181b);
    border: 1px solid var(--orca-border, rgba(0,0,0,0.1));
    border-radius: 20px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.06);
    padding: 6px 10px 8px;
    display: flex; flex-direction: column; gap: 6px;
  }
  .chat-handle-row {
    display: flex; align-items: center; justify-content: center; gap: 8px;
    cursor: pointer; padding: 2px 0 4px; position: relative;
  }
  .chat-handle-pill {
    width: 36px; height: 4px; border-radius: 999px;
    background: var(--orca-border, rgba(128,128,128,0.35));
    transition: background 0.15s, width 0.15s;
  }
  .chat-handle-row:hover .chat-handle-pill {
    width: 48px; background: var(--orca-muted-foreground, #71717a);
  }
  .chat-history {
    display: none; flex-direction: column; gap: 10px;
    max-height: 300px; overflow-y: auto; padding: 4px 4px 6px;
  }
  .chat-card.expanded .chat-history { display: flex; }
  /* Orca-style transcript (mirrors native chat: faint meta, bubble, worked-for rule) */
  .chat-history { max-height: 340px; gap: 16px; padding: 4px 6px 8px; }
  .oc-turn { display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.55;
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
    width: 368px; height: 326px; padding: 0; overflow: visible; max-height: 326px;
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

const app = document.createElement('div')
app.className = 'app'
app.innerHTML = `
  <div class="viewport" id="viewport">
    <div class="stage" id="stage"></div>
  </div>

  <div class="left-dock">
    <div class="floating-card panel-left" id="panel-left">
      <div class="left-tabs">
        <button class="tab-icon-btn active" data-tab="layers" title="Layers">${TOOL_ICONS.layers}</button>
        <button class="tab-icon-btn" data-tab="variables" title="Variables">${TOOL_ICONS.variables}</button>
        <button class="tab-icon-btn" data-tab="components" title="Components">${TOOL_ICONS.components}</button>
        <button class="tab-icon-btn" data-tab="document" title="Document">${TOOL_ICONS.assets}</button>
        <button class="tab-icon-btn" data-tab="files" title="Recent Files & Templates">${TOOL_ICONS.files}</button>
      </div>
      <div class="left-section-title">
        <span id="left-title">Layers</span>
        <span id="layer-count" style="font-size:11px;opacity:0.55;">0</span>
      </div>
      <div class="tree-list" id="tree-list"></div>
    </div>

    <div class="tool-rail">
      <button class="circle-btn" id="btn-toggle-layers" title="Toggle Left Panel (Ctrl/Cmd+\\)">${TOOL_ICONS.sidebar}</button>
      <div class="tool-pill" id="tools">
        <button class="rail-btn active" data-tool="select" title="Select (V)">${TOOL_ICONS.select}</button>
        <button class="rail-btn" data-tool="rectangle" title="Rectangle (R)">${TOOL_ICONS.rectangle}</button>
        <button class="rail-btn" data-tool="ellipse" title="Ellipse (O)">${TOOL_ICONS.ellipse}</button>
        <button class="rail-btn" data-tool="frame" title="Frame (F)">${TOOL_ICONS.frame}</button>
        <button class="rail-btn" data-tool="text" title="Text (T)">${TOOL_ICONS.text}</button>
        <button class="rail-btn" data-tool="note" title="Note (N)">${TOOL_ICONS.note}</button>
        <button class="rail-btn" data-tool="hand" title="Hand / Pan (H)">${TOOL_ICONS.hand}</button>
        <div class="rail-sep"></div>
        <button class="rail-btn" id="btn-undo" title="Undo (Ctrl/Cmd+Z)">${TOOL_ICONS.undo}</button>
        <button class="rail-btn" id="btn-redo" title="Redo (Ctrl/Cmd+Shift+Z)">${TOOL_ICONS.redo}</button>
        <button class="rail-btn" id="btn-fit" title="Fit to Screen">${TOOL_ICONS.fit}</button>
      </div>
      <div style="position:relative;">
        <button class="circle-btn" id="btn-more" title="More Options">${TOOL_ICONS.more}</button>
        <div class="more-menu" id="more-menu">
          <button class="menu-item" id="menu-export-svg"><span>Export SVG</span><span style="opacity:0.5;">.svg</span></button>
          <button class="menu-item" id="menu-export-png"><span>Export PNG (2×)</span><span style="opacity:0.5;">.png</span></button>
          <button class="menu-item" id="menu-toggle-inspector"><span>Toggle Inspector</span><span style="opacity:0.5;">I</span></button>
          <button class="menu-item" id="menu-fit"><span>Fit to Screen</span><span style="opacity:0.5;">1</span></button>
        </div>
      </div>
    </div>
  </div>

  <button class="circle-btn right-expand-btn" id="btn-expand-right" title="Show Inspector" style="width:32px;height:32px;">${TOOL_ICONS.sidebar}</button>
  <div class="right-dock">
    <div class="floating-card panel-right" id="panel-right">
      <div class="left-section-title">
        <span id="props-title" style="display:inline-flex;align-items:center;gap:6px;">Document</span>
        <div style="display:flex;align-items:center;gap:4px;">
          <div id="theme-controls" style="display:none;align-items:center;gap:4px;"></div>
          <button class="icon-btn-sm" id="btn-toggle-right" title="Collapse Inspector">${TOOL_ICONS.sidebar}</button>
        </div>
      </div>
      <div class="props-body" id="props-body"></div>
    </div>
  </div>

  <div class="zoom-pill" id="zoom-pill">
    <button id="btn-zoom-out" title="Zoom Out">−</button>
    <button id="btn-zoom-reset" title="Reset 100%">100%</button>
    <button id="btn-zoom-in" title="Zoom In">+</button>
  </div>
  <div class="status-toast" id="status-toast"></div>
`
document.body.appendChild(app)

const viewport = document.getElementById('viewport')!
const stage = document.getElementById('stage')!
const panelLeft = document.getElementById('panel-left')!
const panelRight = document.getElementById('panel-right')!
const leftTitle = document.getElementById('left-title')!
const treeList = document.getElementById('tree-list')!
const layerCount = document.getElementById('layer-count')!
const propsTitle = document.getElementById('props-title')!
const propsBody = document.getElementById('props-body')!
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement
const btnZoomReset = document.getElementById('btn-zoom-reset')!
const themeControls = document.getElementById('theme-controls')!
const moreMenu = document.getElementById('more-menu')!
const statusToast = document.getElementById('status-toast')!

let currentDoc: PenDocument = createEmptyPenDocument()
let selectedId: string | null = null
let activeTool: ToolMode = 'select'
let activeLeftTab: LeftTab = 'layers'
let activeTheme: ThemeMap = {}
let zoom = 1
let panX = 300
let panY = 40
let spaceHeld = false
let parseError: string | null = null
const expandedIds = new Set<string>()

const undoStack: PenDocument[] = []
const redoStack: PenDocument[] = []
let session: Awaited<ReturnType<typeof start>> | null = null
let toastTimer: number | undefined
let saveStateTimer: number | undefined

const UI_STATE_KEY = 'orca-pen-dev:ui'
let chatBox: ChatBoxHandle | null = null
let savedChatState: { agentId?: string; model?: string; executionMode?: 'canvas' | 'terminal' } = {}

function getDocStateKey(doc: PenDocument): string {
  if (doc.fileToken) return `orca-pen-dev:doc:${doc.fileToken}`
  const firstId = doc.children[0]?.id ?? 'empty'
  const firstName = doc.children[0]?.name ?? ''
  return `orca-pen-dev:doc:${firstId}:${firstName}:${doc.children.length}`
}

function saveUiState() {
  try {
    const chatState = chatBox ? chatBox.getState() : savedChatState
    localStorage.setItem(
      UI_STATE_KEY,
      JSON.stringify({
        leftCollapsed: panelLeft.classList.contains('collapsed'),
        rightCollapsed: panelRight.classList.contains('collapsed'),
        activeLeftTab,
        ...chatState
      })
    )
  } catch {}
}

function restoreUiState() {
  try {
    const raw = localStorage.getItem(UI_STATE_KEY)
    if (raw) {
      const st = JSON.parse(raw) as {
        leftCollapsed?: boolean
        rightCollapsed?: boolean
        activeLeftTab?: LeftTab
        agentId?: string
        model?: string
        executionMode?: 'canvas' | 'terminal'
      }
      if (st.leftCollapsed) panelLeft.classList.add('collapsed')
      if (st.rightCollapsed) {
        panelRight.classList.add('collapsed')
        btnExpandRight.classList.add('visible')
        zoomPill.classList.add('right-collapsed')
      }
      if (st.activeLeftTab) {
        activeLeftTab = st.activeLeftTab
        document.querySelectorAll('.left-tabs .tab-icon-btn').forEach((b) => {
          b.classList.toggle('active', (b as HTMLElement).dataset.tab === activeLeftTab)
        })
      }
      savedChatState = { agentId: st.agentId, model: st.model, executionMode: st.executionMode }
    }
  } catch {}
}

function saveDocState() {
  clearTimeout(saveStateTimer)
  saveStateTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(
        getDocStateKey(currentDoc),
        JSON.stringify({
          zoom,
          panX,
          panY,
          selectedId,
          expandedIds: Array.from(expandedIds),
          activeTheme
        })
      )
    } catch {}
  }, 120)
}

function restoreDocState(doc: PenDocument): boolean {
  try {
    const raw = localStorage.getItem(getDocStateKey(doc))
    if (!raw) return false
    const st = JSON.parse(raw) as {
      zoom?: number
      panX?: number
      panY?: number
      selectedId?: string | null
      expandedIds?: string[]
      activeTheme?: ThemeMap
    }
    if (typeof st.zoom === 'number' && Number.isFinite(st.zoom)) zoom = st.zoom
    if (typeof st.panX === 'number' && Number.isFinite(st.panX)) panX = st.panX
    if (typeof st.panY === 'number' && Number.isFinite(st.panY)) panY = st.panY
    if (Array.isArray(st.expandedIds)) {
      expandedIds.clear()
      for (const id of st.expandedIds) expandedIds.add(id)
    }
    if (st.selectedId && findNodeById(doc.children, st.selectedId)) {
      selectedId = st.selectedId
    }
    if (st.activeTheme && typeof st.activeTheme === 'object') {
      activeTheme = { ...activeTheme, ...st.activeTheme }
    }
    applyTransform()
    return typeof st.zoom === 'number' && typeof st.panX === 'number' && typeof st.panY === 'number'
  } catch {
    return false
  }
}

function showToast(msg: string) {
  statusToast.textContent = msg
  statusToast.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => statusToast.classList.remove('visible'), 2200)
}

function applyTransform() {
  stage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`
  viewport.style.backgroundPosition = `${panX}px ${panY}px`
  viewport.style.backgroundSize = `${20 * zoom}px ${20 * zoom}px`
  btnZoomReset.textContent = `${Math.round(zoom * 100)}%`
  saveDocState()
}

function initDefaultTheme(doc: PenDocument) {
  if (!doc.themes) return
  for (const [axis, values] of Object.entries(doc.themes)) {
    if (!activeTheme[axis] && values.length > 0) {
      activeTheme[axis] = values[0]
    }
  }
}

function renderThemeControls() {
  themeControls.innerHTML = ''
  if (!currentDoc.themes || Object.keys(currentDoc.themes).length === 0) {
    themeControls.style.display = 'none'
    return
  }
  themeControls.style.display = 'flex'
  for (const [axis, values] of Object.entries(currentDoc.themes)) {
    const sel = document.createElement('select')
    sel.className = 'prop-select'
    sel.style.width = 'auto'
    sel.style.padding = '2px 5px'
    sel.style.fontSize = '11px'
    for (const v of values) {
      const opt = document.createElement('option')
      opt.value = v
      opt.textContent = v
      if (activeTheme[axis] === v) opt.selected = true
      sel.appendChild(opt)
    }
    sel.addEventListener('change', () => {
      activeTheme[axis] = sel.value
      renderAll()
    })
    themeControls.appendChild(sel)
  }
}

function pushHistory(prev: PenDocument) {
  undoStack.push(structuredClone(prev))
  if (undoStack.length > 50) undoStack.shift()
  redoStack.length = 0
  updateHistoryButtons()
}

function updateHistoryButtons() {
  btnUndo.disabled = undoStack.length === 0
  btnRedo.disabled = redoStack.length === 0
}

function commitDoc(nextDoc: PenDocument, recordHistory = true) {
  if (recordHistory) pushHistory(currentDoc)
  currentDoc = nextDoc
  parseError = null
  renderAll()
  if (session && !session.readOnly) {
    session.change(serializePenDocument(currentDoc))
  }
}

function undo() {
  const prev = undoStack.pop()
  if (!prev) return
  redoStack.push(structuredClone(currentDoc))
  currentDoc = prev
  updateHistoryButtons()
  renderAll()
  if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
}

function redo() {
  const next = redoStack.pop()
  if (!next) return
  undoStack.push(structuredClone(currentDoc))
  currentDoc = next
  updateHistoryButtons()
  renderAll()
  if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
}

function setTool(tool: ToolMode) {
  activeTool = tool
  document.querySelectorAll('#tools [data-tool]').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.tool === tool)
  })
  viewport.classList.toggle('tool-hand', tool === 'hand')
  viewport.classList.toggle('tool-create', tool !== 'select' && tool !== 'hand')
}

function expandAncestors(targetId: string) {
  const walk = (nodes: PenNode[], trail: string[]): boolean => {
    for (const n of nodes) {
      if (n.id === targetId) {
        for (const ancId of trail) expandedIds.add(ancId)
        return true
      }
      if (n.children && walk(n.children, [...trail, n.id])) {
        return true
      }
    }
    return false
  }
  walk(currentDoc.children, [])
}

function renderLeftPanel() {
  treeList.innerHTML = ''
  const titles: Record<LeftTab, string> = {
    layers: 'Layers',
    variables: 'Variables',
    components: 'Components',
    document: 'Document',
    files: 'Recent Files'
  }
  leftTitle.textContent = titles[activeLeftTab]

  if (activeLeftTab === 'files') {
    layerCount.textContent = ''
    void renderFilesTab()
    return
  }

  if (activeLeftTab === 'layers') {
    layerCount.textContent = String(countNodes(currentDoc.children))
    const walk = (nodes: PenNode[], depth: number) => {
      for (const node of nodes) {
        const hasChildren = Boolean(node.children && node.children.length > 0)
        const isExpanded = expandedIds.has(node.id)
        const row = document.createElement('div')
        row.className = 'tree-row' + (node.id === selectedId ? ' selected' : '')
        row.style.paddingLeft = `${10 + depth * 14}px`
        if (node.enabled === false) row.style.opacity = '0.45'

        const chev = document.createElement('span')
        chev.className = 'tree-chevron'
        chev.innerHTML = hasChildren ? (isExpanded ? CHEVRON_DOWN : CHEVRON_RIGHT) : ''
        if (hasChildren) {
          chev.addEventListener('click', (e) => {
            e.stopPropagation()
            if (isExpanded) expandedIds.delete(node.id)
            else expandedIds.add(node.id)
            saveDocState()
            renderLeftPanel()
          })
        }

        const icon = document.createElement('span')
        icon.className = 'tree-icon'
        icon.innerHTML = node.reusable ? NODE_ICONS.variants : NODE_ICONS[node.type] ?? '•'

        const name = document.createElement('span')
        name.className = 'tree-name'
        name.textContent = node.name || node.id

        row.append(chev, icon, name)
        row.addEventListener('click', () => {
          selectedId = node.id
          renderAll()
        })
        treeList.appendChild(row)

        if (hasChildren && isExpanded) {
          walk(node.children!, depth + 1)
        }
      }
    }
    walk(currentDoc.children, 0)
    const activeRow = treeList.querySelector('.tree-row.selected') as HTMLElement | null
    if (activeRow) activeRow.scrollIntoView({ block: 'nearest' })
    return
  }

  if (activeLeftTab === 'variables') {
    const entries = Object.entries(currentDoc.variables ?? {})
    layerCount.textContent = String(entries.length)
    if (entries.length === 0) {
      treeList.innerHTML = '<div style="padding:14px;font-size:12px;opacity:0.55;">No variables defined</div>'
      return
    }
    for (const [k, def] of entries) {
      const row = document.createElement('div')
      row.className = 'tree-row'
      const val = Array.isArray(def.value) ? def.value[0]?.value : def.value
      const swatch =
        def.type === 'color' && typeof val === 'string'
          ? `<span style="width:12px;height:12px;border-radius:3px;background:${val};border:1px solid rgba(128,128,128,0.3);flex-shrink:0;"></span>`
          : `<span class="tree-icon">$</span>`
      row.innerHTML = `${swatch}<span class="tree-name">${k}</span><span style="font-size:11px;opacity:0.6;">${String(val ?? '')}</span>`
      treeList.appendChild(row)
    }
    return
  }

  if (activeLeftTab === 'components') {
    const comps: PenNode[] = []
    const collect = (nodes: PenNode[]) => {
      for (const n of nodes) {
        if (n.reusable || n.type === 'variants') comps.push(n)
        if (n.children) collect(n.children)
      }
    }
    collect(currentDoc.children)
    layerCount.textContent = String(comps.length)
    if (comps.length === 0) {
      treeList.innerHTML = '<div style="padding:14px;font-size:12px;opacity:0.55;">No reusable components</div>'
      return
    }
    for (const c of comps) {
      const row = document.createElement('div')
      row.className = 'tree-row' + (c.id === selectedId ? ' selected' : '')
      row.innerHTML = `<span class="tree-icon">${NODE_ICONS.variants}</span><span class="tree-name">${c.name || c.id}</span>`

      const insertBtn = document.createElement('button')
      insertBtn.className = 'btn-flat'
      insertBtn.style.cssText = 'padding:1px 6px;font-size:10px;flex-shrink:0;'
      insertBtn.textContent = '+ Use'
      insertBtn.title = 'Insert component instance onto canvas'
      insertBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        if (session?.readOnly) return
        const refId = genId('ref')
        const targetParent = selectedId && selectedId !== c.id ? findNodeById(currentDoc.children, selectedId) : null
        const parentId = targetParent && (targetParent.type === 'frame' || targetParent.type === 'group') ? targetParent.id : null
        const refNode: PenNode = {
          id: refId,
          type: 'ref',
          name: c.name || 'Instance',
          ref: c.id,
          ...(parentId && targetParent?.type === 'frame' && targetParent.layout !== 'none'
            ? {}
            : { x: Math.round((c.x ?? 0) + (typeof c.width === 'number' ? c.width : 160) + 40), y: c.y ?? 40 })
        }
        selectedId = refId
        commitDoc({ ...currentDoc, children: insertNodeInTree(currentDoc.children, parentId, refNode) })
        requestAnimationFrame(() => focusNodeInViewport(refId))
      })
      row.appendChild(insertBtn)

      row.addEventListener('click', () => {
        selectedId = c.id
        renderAll()
        requestAnimationFrame(() => focusNodeInViewport(c.id))
      })
      treeList.appendChild(row)
    }
    return
  }

  layerCount.textContent = `v${currentDoc.version}`
  treeList.innerHTML = `
    <div style="padding:12px 14px;font-size:12px;line-height:1.7;opacity:0.85;">
      <div>Schema: <b>v${currentDoc.version}</b></div>
      <div>Nodes: <b>${countNodes(currentDoc.children)}</b></div>
      <div>Variables: <b>${Object.keys(currentDoc.variables ?? {}).length}</b></div>
      <div>Mode: <b>${session?.readOnly ? 'Read-only' : 'Editable'}</b></div>
    </div>
  `
}

async function renderFilesTab() {
  treeList.innerHTML = '<div style="padding:14px;font-size:11px;opacity:0.6;">Loading recent files...</div>'
  try {
    const res = (await orca.plugin.request('pen.getRecentFiles')) as {
      files: Array<{ name: string; path: string; displayPath: string; mtime: number }>
    }
    const files = res?.files ?? []
    treeList.innerHTML = `
      <div style="padding:6px 0;display:flex;flex-direction:column;gap:2px;">
        <div class="tree-row" id="editor-btn-new-file" style="cursor:pointer;padding-left:12px;font-weight:500;">
          <span class="tree-icon" style="color:var(--orca-muted-foreground);">${TOOL_ICONS.plus}</span>
          <span class="tree-name">New .pen file</span>
        </div>
        <div style="margin-top:4px;">
          ${files.length === 0 ? '<div style="padding:8px 12px;font-size:11px;opacity:0.5;">No recent files</div>' : ''}
          ${files
            .map(
              (f) => `
            <div class="tree-row editor-file-item" data-path="${f.path}" style="cursor:pointer;padding-left:12px;display:flex;align-items:baseline;gap:6px;">
              <span class="tree-icon" style="flex-shrink:0;">${TOOL_ICONS.files}</span>
              <span class="tree-name" style="flex-shrink:0;max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${f.name}</span>
              <span style="font-size:10px;opacity:0.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;">${f.displayPath}</span>
            </div>
          `
            )
            .join('')}
        </div>
        ${
          files.length > 0
            ? `
          <div class="tree-row" id="editor-btn-clear-recent" style="cursor:pointer;padding-left:12px;opacity:0.65;font-size:11px;margin-top:2px;">
            <span class="tree-name">Clear Recent Files</span>
          </div>
        `
            : ''
        }
        <div style="height:1px;background:var(--orca-border,rgba(0,0,0,0.08));margin:8px 12px;"></div>
        <div style="padding:2px 12px 6px;font-size:10px;font-weight:600;opacity:0.5;text-transform:uppercase;letter-spacing:0.5px;">Templates</div>
        ${[
          { id: 'welcome', label: 'Welcome' },
          { id: 'shadcn', label: 'Shadcn UI' },
          { id: 'halo', label: 'Halo' },
          { id: 'lunaris', label: 'Lunaris' },
          { id: 'nitro', label: 'Nitro' },
          { id: 'demo', label: 'Demo' }
        ]
          .map(
            (t) => `
          <div class="tree-row editor-template-item" data-template="${t.id}" style="cursor:pointer;padding-left:12px;">
            <span class="tree-icon">🎨</span>
            <span class="tree-name">${t.label}</span>
          </div>
        `
          )
          .join('')}
      </div>
    `

    treeList.querySelector('#editor-btn-new-file')?.addEventListener('click', () => {
      void orca.plugin.request('pen.newFile')
    })
    treeList.querySelector('#editor-btn-clear-recent')?.addEventListener('click', async () => {
      await orca.plugin.request('pen.clearRecentFiles')
      void renderFilesTab()
    })
    treeList.querySelectorAll('.editor-file-item').forEach((el) => {
      el.addEventListener('click', () => {
        const p = (el as HTMLElement).dataset.path
        if (p) void orca.plugin.request('pen.openFile', { path: p })
      })
    })
    treeList.querySelectorAll('.editor-template-item').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.template
        if (id) void orca.plugin.request('pen.openTemplate', { templateId: id })
      })
    })
  } catch (err) {
    treeList.innerHTML = `<div style="padding:14px;font-size:11px;color:var(--orca-destructive,#ef4444);">Failed to load files</div>`
  }
}

function renderInspector() {
  propsBody.innerHTML = ''
  const node = selectedId ? findNodeById(currentDoc.children, selectedId) : null
  if (!node) {
    propsTitle.textContent = 'Document'
    const info = document.createElement('div')
    info.className = 'prop-section'
    info.innerHTML = `
      <div class="prop-section-title">Overview</div>
      <div style="opacity:0.75;line-height:1.6;">
        Version: <b>${currentDoc.version}</b><br/>
        Layers: <b>${countNodes(currentDoc.children)}</b><br/>
        Mode: <b>${session?.readOnly ? 'Read-only' : 'Editable'}</b>
      </div>
    `
    propsBody.appendChild(info)
    return
  }

  propsTitle.innerHTML = `<span class="tree-icon">${NODE_ICONS[node.type] ?? ''}</span><span>${node.type.charAt(0).toUpperCase() + node.type.slice(1)}</span>`
  const patchNode = (patch: Partial<PenNode>) => {
    if (session?.readOnly) return
    commitDoc({ ...currentDoc, children: updateNodeInTree(currentDoc.children, node.id, patch) })
  }

  // Create Component + Name + Duplicate/Delete
  const idSec = document.createElement('div')
  idSec.className = 'prop-section'
  const compBtn = document.createElement('button')
  compBtn.className = 'btn-flat'
  compBtn.style.width = '100%'
  compBtn.textContent = node.reusable ? '◇ Component (Reusable)' : '◇ Create Component'
  compBtn.onclick = () => patchNode({ reusable: !node.reusable })
  idSec.appendChild(compBtn)
  idSec.appendChild(makeTextField('Name', node.name ?? '', (v) => patchNode({ name: v })))
  const actions = document.createElement('div')
  actions.style.cssText = 'display:flex;gap:6px;margin-top:2px;'
  const dupBtn = document.createElement('button')
  dupBtn.className = 'btn-flat'
  dupBtn.style.flex = '1'
  dupBtn.textContent = 'Duplicate'
  dupBtn.onclick = duplicateSelected
  const delBtn = document.createElement('button')
  delBtn.className = 'btn-flat'
  delBtn.style.flex = '1'
  delBtn.style.color = '#ef4444'
  delBtn.textContent = 'Delete'
  delBtn.onclick = deleteSelected
  actions.append(dupBtn, delBtn)
  idSec.appendChild(actions)
  propsBody.appendChild(idSec)

  // Position
  const posSec = document.createElement('div')
  posSec.className = 'prop-section'
  posSec.innerHTML = `<div class="prop-section-title">Position</div>`
  const posGrid = document.createElement('div')
  posGrid.className = 'prop-grid'
  posGrid.append(
    makePillNumber('X', node.x ?? 0, (v) => patchNode({ x: v })),
    makePillNumber('Y', node.y ?? 0, (v) => patchNode({ y: v })),
    makePillNumber('∠', typeof node.rotation === 'number' ? node.rotation : 0, (v) => patchNode({ rotation: v }))
  )
  const flipSeg = document.createElement('div')
  flipSeg.className = 'seg-group'
  const rot90Btn = document.createElement('button')
  rot90Btn.className = 'seg-btn'
  rot90Btn.textContent = '↻'
  rot90Btn.title = 'Rotate +90°'
  rot90Btn.onclick = () => patchNode({ rotation: ((typeof node.rotation === 'number' ? node.rotation : 0) + 90) % 360 })
  const flipXBtn = document.createElement('button')
  flipXBtn.className = 'seg-btn' + (node.flipX ? ' active' : '')
  flipXBtn.textContent = '⇆'
  flipXBtn.title = 'Flip Horizontal'
  flipXBtn.onclick = () => patchNode({ flipX: !node.flipX })
  const flipYBtn = document.createElement('button')
  flipYBtn.className = 'seg-btn' + (node.flipY ? ' active' : '')
  flipYBtn.textContent = '⇅'
  flipYBtn.title = 'Flip Vertical'
  flipYBtn.onclick = () => patchNode({ flipY: !node.flipY })
  flipSeg.append(rot90Btn, flipXBtn, flipYBtn)
  posGrid.appendChild(flipSeg)
  posSec.appendChild(posGrid)
  propsBody.appendChild(posSec)

  // Layout
  const laySec = document.createElement('div')
  laySec.className = 'prop-section'
  laySec.innerHTML = `<div class="prop-section-title">Layout</div><div class="prop-sublabel">Dimensions</div>`
  const dimGrid = document.createElement('div')
  dimGrid.className = 'prop-grid'
  dimGrid.append(
    makePillDim('W', node.width, (v) => patchNode({ width: v })),
    makePillDim('H', node.height, (v) => patchNode({ height: v }))
  )
  laySec.appendChild(dimGrid)

  const fillChecks = document.createElement('div')
  fillChecks.className = 'prop-grid'
  const fwLabel = document.createElement('label')
  fwLabel.className = 'check-row'
  const fwCheck = document.createElement('input')
  fwCheck.type = 'checkbox'
  fwCheck.checked = node.width === 'fill_container'
  fwCheck.onchange = () => patchNode({ width: fwCheck.checked ? 'fill_container' : 200 })
  fwLabel.append(fwCheck, document.createTextNode('Fill Width'))

  const fhLabel = document.createElement('label')
  fhLabel.className = 'check-row'
  const fhCheck = document.createElement('input')
  fhCheck.type = 'checkbox'
  fhCheck.checked = node.height === 'fill_container'
  fhCheck.onchange = () => patchNode({ height: fhCheck.checked ? 'fill_container' : 100 })
  fhLabel.append(fhCheck, document.createTextNode('Fill Height'))
  fillChecks.append(fwLabel, fhLabel)
  laySec.appendChild(fillChecks)

  if (node.type === 'frame' || node.type === 'variants') {
    const resLbl = document.createElement('div')
    resLbl.className = 'prop-sublabel'
    resLbl.textContent = 'Direction'
    laySec.appendChild(resLbl)
    const dirSeg = document.createElement('div')
    dirSeg.className = 'seg-group'
    for (const [val, lbl] of [['none', 'Free'], ['horizontal', '→ Horiz'], ['vertical', '↓ Vert']] as const) {
      const b = document.createElement('button')
      b.className = 'seg-btn' + ((node.layout ?? 'horizontal') === val ? ' active' : '')
      b.textContent = lbl
      b.onclick = () => patchNode({ layout: val })
      dirSeg.appendChild(b)
    }
    laySec.appendChild(dirSeg)

    const lgrid = document.createElement('div')
    lgrid.className = 'prop-grid'
    lgrid.append(
      makePillNumber('Gap', typeof node.gap === 'number' ? node.gap : 0, (v) => patchNode({ gap: v })),
      makePillText('Pad', Array.isArray(node.padding) ? node.padding.join(',') : String(node.padding ?? 0), (v) => {
        const parts = v.split(',').map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n))
        if (parts.length === 1) patchNode({ padding: parts[0] })
        else if (parts.length === 2) patchNode({ padding: [parts[0], parts[1]] })
        else if (parts.length === 4) patchNode({ padding: [parts[0], parts[1], parts[2], parts[3]] })
      }),
      makeSelectField('Justify', node.justifyContent ?? 'start', ['start', 'center', 'end', 'space_between', 'space_around'], (v) =>
        patchNode({ justifyContent: v as PenNode['justifyContent'] })
      ),
      makeSelectField('Align', node.alignItems ?? 'start', ['start', 'center', 'end'], (v) =>
        patchNode({ alignItems: v as PenNode['alignItems'] })
      )
    )
    laySec.appendChild(lgrid)
  }
  propsBody.appendChild(laySec)

  // Appearance
  const appSec = document.createElement('div')
  appSec.className = 'prop-section'
  const appHead = document.createElement('div')
  appHead.className = 'prop-section-head'
  appHead.innerHTML = `<span class="prop-section-title">Appearance</span>`
  const visBtn = document.createElement('button')
  visBtn.className = 'icon-btn-sm'
  visBtn.title = node.enabled === false ? 'Show' : 'Hide'
  visBtn.textContent = node.enabled === false ? '🚫' : '👁'
  visBtn.onclick = () => patchNode({ enabled: node.enabled === false ? true : false })
  appHead.appendChild(visBtn)
  appSec.appendChild(appHead)
  const appGrid = document.createElement('div')
  appGrid.className = 'prop-grid'
  appGrid.append(
    makePillNumber('◐', Math.round((typeof node.opacity === 'number' ? node.opacity : 1) * 100), (v) =>
      patchNode({ opacity: Math.min(1, Math.max(0, v / 100)) })
    ),
    makePillNumber('⌜⌟', typeof node.cornerRadius === 'number' ? node.cornerRadius : 0, (v) => patchNode({ cornerRadius: v }))
  )
  appSec.appendChild(appGrid)
  propsBody.appendChild(appSec)

  // Fill
  const fillSec = document.createElement('div')
  fillSec.className = 'prop-section'
  const fillHead = document.createElement('div')
  fillHead.className = 'prop-section-head'
  fillHead.innerHTML = `<span class="prop-section-title">Fill</span>`
  const addFillBtn = document.createElement('button')
  addFillBtn.className = 'icon-btn-sm'
  addFillBtn.textContent = '+'
  addFillBtn.title = 'Set Fill'
  addFillBtn.onclick = () => patchNode({ fill: '#6366f1' })
  fillHead.appendChild(addFillBtn)
  fillSec.appendChild(fillHead)
  const currentFill = extractPrimaryFillColor(node.fill, currentDoc.variables, activeTheme) ?? ''
  fillSec.appendChild(
    makeFillRow(typeof node.fill === 'string' ? node.fill : currentFill, currentFill || '#0E0F12', (v) =>
      patchNode({ fill: v || undefined })
    )
  )
  propsBody.appendChild(fillSec)

  // Stroke
  const strokeSec = document.createElement('div')
  strokeSec.className = 'prop-section'
  strokeSec.innerHTML = `<div class="prop-section-head"><span class="prop-section-title">Stroke</span></div>`
  const currentStroke = extractPrimaryFillColor(node.stroke, currentDoc.variables, activeTheme) ?? ''
  strokeSec.appendChild(
    makeFillRow(typeof node.stroke === 'string' ? node.stroke : currentStroke, currentStroke || '#E3E4E8', (v) =>
      patchNode({ stroke: v || undefined })
    )
  )
  strokeSec.appendChild(
    makePillNumber('Width', typeof node.strokeWidth === 'number' ? node.strokeWidth : 0, (v) => patchNode({ strokeWidth: v }))
  )
  propsBody.appendChild(strokeSec)

  // Typography
  if (node.type === 'text' || node.type === 'note') {
    const txtSec = document.createElement('div')
    txtSec.className = 'prop-section'
    txtSec.innerHTML = `<div class="prop-section-title">Typography</div>`
    const ta = document.createElement('textarea')
    ta.className = 'prop-textarea'
    ta.value = node.content ?? ''
    ta.addEventListener('change', () => patchNode({ content: ta.value }))
    txtSec.appendChild(ta)
    if (node.type === 'text') {
      const ffInp = document.createElement('input')
      ffInp.className = 'prop-input'
      ffInp.value = node.fontFamily ?? 'Inter'
      ffInp.addEventListener('change', () => patchNode({ fontFamily: ffInp.value }))
      txtSec.appendChild(ffInp)

      const tgrid = document.createElement('div')
      tgrid.className = 'prop-grid'
      const wSel = document.createElement('select')
      wSel.className = 'prop-select'
      for (const [val, lbl] of [['normal', 'Regular'], ['500', 'Medium'], ['600', 'Semi Bold'], ['700', 'Bold'], ['800', 'Extra Bold']] as const) {
        const opt = document.createElement('option')
        opt.value = val
        opt.textContent = lbl
        if (String(node.fontWeight ?? 'normal') === val || (val === 'normal' && node.fontWeight === '400')) opt.selected = true
        wSel.appendChild(opt)
      }
      wSel.addEventListener('change', () => patchNode({ fontWeight: wSel.value }))
      tgrid.append(
        wSel,
        makePillNumber('AA', typeof node.fontSize === 'number' ? node.fontSize : 14, (v) => patchNode({ fontSize: v })),
        makePillNumber('↕', typeof node.lineHeight === 'number' ? node.lineHeight : 1.3, (v) => patchNode({ lineHeight: v }), 0.1),
        makePillNumber('|A|', typeof node.letterSpacing === 'number' ? node.letterSpacing : 0, (v) => patchNode({ letterSpacing: v }), 0.2)
      )
      txtSec.appendChild(tgrid)

      const alignRow = document.createElement('div')
      alignRow.className = 'prop-grid'
      const hSeg = document.createElement('div')
      hSeg.className = 'seg-group'
      for (const [val, lbl] of [['left', '⫷'], ['center', '⫶'], ['right', '⫸'], ['justify', '☰']] as const) {
        const b = document.createElement('button')
        b.className = 'seg-btn' + ((node.textAlign ?? 'left') === val ? ' active' : '')
        b.textContent = lbl
        b.onclick = () => patchNode({ textAlign: val })
        hSeg.appendChild(b)
      }
      const vSeg = document.createElement('div')
      vSeg.className = 'seg-group'
      for (const [val, lbl] of [['top', '⊤'], ['middle', '┼'], ['bottom', '⊥']] as const) {
        const b = document.createElement('button')
        b.className = 'seg-btn' + ((node.textAlignVertical ?? 'top') === val ? ' active' : '')
        b.textContent = lbl
        b.onclick = () => patchNode({ textAlignVertical: val })
        vSeg.appendChild(b)
      }
      alignRow.append(hSeg, vSeg)
      txtSec.appendChild(alignRow)

      txtSec.appendChild(
        makeSelectField('Growth', node.textGrowth ?? 'auto', ['auto', 'fixed-width', 'fixed-width-height'], (v) =>
          patchNode({ textGrowth: v as PenNode['textGrowth'] })
        )
      )
    }
    propsBody.appendChild(txtSec)
  }

  // Code preview (HTML + Tailwind)
  const codeSec = document.createElement('div')
  codeSec.className = 'prop-section'
  codeSec.innerHTML = `<div class="prop-section-head"><span class="prop-section-title">Code (HTML + Tailwind)</span></div>`
  const pre = document.createElement('div')
  pre.className = 'code-preview'
  pre.textContent = buildTailwindSnippet(node)
  codeSec.appendChild(pre)
  propsBody.appendChild(codeSec)
}

function makePillText(prefix: string, value: string, onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = value
  inp.addEventListener('change', () => onChange(inp.value))
  wrap.appendChild(inp)
  return wrap
}

function makePillNumber(prefix: string, value: number, onChange: (v: number) => void, step = 1): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.type = 'number'
  inp.step = String(step)
  inp.className = 'pill-input'
  inp.value = String(value)
  inp.addEventListener('change', () => {
    const n = Number(inp.value)
    if (Number.isFinite(n)) onChange(n)
  })
  wrap.appendChild(inp)
  return wrap
}

function makePillDim(prefix: string, value: number | string | undefined, onChange: (v: number | string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = value !== undefined ? String(value) : ''
  inp.placeholder = 'auto'
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return
    const num = Number(raw)
    onChange(Number.isFinite(num) ? num : raw)
  })
  wrap.appendChild(inp)
  return wrap
}

function makeFillRow(textVal: string, swatchHex: string, onChange: (v: string) => void): HTMLElement {
  const row = document.createElement('div')
  row.className = 'fill-row'
  const picker = document.createElement('input')
  picker.type = 'color'
  picker.className = 'color-swatch'
  picker.value = /^#[0-9a-f]{6}$/i.test(swatchHex) ? swatchHex : '#0E0F12'
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = textVal.replace(/^#/, '')
  inp.placeholder = 'none'
  const clearBtn = document.createElement('button')
  clearBtn.className = 'icon-btn-sm'
  clearBtn.textContent = '−'
  clearBtn.title = 'Clear'
  clearBtn.onclick = () => {
    inp.value = ''
    onChange('')
  }
  picker.addEventListener('input', () => {
    inp.value = picker.value.replace(/^#/, '')
    onChange(picker.value)
  })
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return onChange('')
    onChange(/^[0-9a-f]{3,8}$/i.test(raw) ? `#${raw}` : raw)
  })
  row.append(picker, inp, clearBtn)
  return row
}

function buildTailwindSnippet(node: PenNode): string {
  const cls: string[] = []
  if (node.layout === 'vertical') cls.push('flex flex-col')
  else if (node.layout === 'horizontal') cls.push('flex flex-row')
  if (typeof node.gap === 'number') cls.push(`gap-[${node.gap}px]`)
  if (typeof node.cornerRadius === 'number' && node.cornerRadius > 0) cls.push(`rounded-[${node.cornerRadius}px]`)
  if (typeof node.fill === 'string') cls.push(node.type === 'text' ? `text-[${node.fill}]` : `bg-[${node.fill}]`)
  if (typeof node.fontSize === 'number') cls.push(`text-[${node.fontSize}px]`)
  if (node.type === 'text') return `<p className="${cls.join(' ')}">${node.content ?? ''}</p>`
  return `<div className="${cls.join(' ')}" />`
}

function makeTextField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = value
  inp.addEventListener('change', () => onChange(inp.value))
  wrap.appendChild(inp)
  return wrap
}

function makeNumberField(label: string, value: number, onChange: (v: number) => void, step = 1): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.type = 'number'
  inp.step = String(step)
  inp.className = 'prop-input'
  inp.value = String(value)
  inp.addEventListener('change', () => {
    const n = Number(inp.value)
    if (Number.isFinite(n)) onChange(n)
  })
  wrap.appendChild(inp)
  return wrap
}

function makeDimField(label: string, value: number | string | undefined, onChange: (v: number | string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = value !== undefined ? String(value) : ''
  inp.placeholder = 'auto'
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return
    const num = Number(raw)
    onChange(Number.isFinite(num) ? num : raw)
  })
  wrap.appendChild(inp)
  return wrap
}

function makeSelectField(label: string, value: string, options: string[], onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const sel = document.createElement('select')
  sel.className = 'prop-select'
  for (const o of options) {
    const opt = document.createElement('option')
    opt.value = o
    opt.textContent = o
    if (o === value) opt.selected = true
    sel.appendChild(opt)
  }
  sel.addEventListener('change', () => onChange(sel.value))
  wrap.appendChild(sel)
  return wrap
}

function makeColorField(label: string, textVal: string, swatchHex: string, onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const row = document.createElement('div')
  row.className = 'color-row'
  const picker = document.createElement('input')
  picker.type = 'color'
  picker.className = 'color-swatch'
  picker.value = /^#[0-9a-f]{6}$/i.test(swatchHex) ? swatchHex : '#6366f1'
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = textVal
  inp.placeholder = 'none or #hex or $var'
  picker.addEventListener('input', () => {
    inp.value = picker.value
    onChange(picker.value)
  })
  inp.addEventListener('change', () => onChange(inp.value.trim()))
  row.append(picker, inp)
  wrap.appendChild(row)
  return wrap
}

function renderCanvas() {
  viewport.querySelector('.error-banner')?.remove()
  if (parseError) {
    const err = document.createElement('div')
    err.className = 'error-banner'
    err.textContent = `Invalid .pen JSON: ${parseError}`
    viewport.appendChild(err)
  }

  renderDocumentToCanvas(stage, currentDoc, activeTheme, {
    selectedId,
    onSelect: (id) => {
      selectedId = id
      if (id) expandAncestors(id)
      renderAll()
    },
    onStartDrag: (node, startEvent) => {
      if (activeTool !== 'select' || spaceHeld || session?.readOnly) return
      const parentInfo = findParentOf(currentDoc.children, node.id)
      const inFlex =
        parentInfo?.parent &&
        (parentInfo.parent.type === 'frame' || parentInfo.parent.type === 'variants') &&
        parentInfo.parent.layout !== 'none' &&
        node.layoutPosition !== 'absolute'
      if (inFlex) return

      const startX = startEvent.clientX
      const startY = startEvent.clientY
      const origX = node.x ?? 0
      const origY = node.y ?? 0
      let moved = false
      const snapshot = structuredClone(currentDoc)

      const onMove = (ev: MouseEvent) => {
        const dx = Math.round((ev.clientX - startX) / zoom)
        const dy = Math.round((ev.clientY - startY) / zoom)
        if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return
        moved = true
        currentDoc = {
          ...currentDoc,
          children: updateNodeInTree(currentDoc.children, node.id, { x: origX + dx, y: origY + dy })
        }
        renderCanvas()
      }
      const onUp = () => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        if (moved) {
          pushHistory(snapshot)
          renderInspector()
          if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
        }
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    },
    onStartResize: (node, handle, startEvent) => {
      if (session?.readOnly) return
      const startX = startEvent.clientX
      const startY = startEvent.clientY
      const origX = node.x ?? 0
      const origY = node.y ?? 0
      const origW = typeof node.width === 'number' ? node.width : 120
      const origH = typeof node.height === 'number' ? node.height : 80
      let moved = false
      const snapshot = structuredClone(currentDoc)

      const onMove = (ev: MouseEvent) => {
        const dx = Math.round((ev.clientX - startX) / zoom)
        const dy = Math.round((ev.clientY - startY) / zoom)
        if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return
        moved = true
        const patch: Partial<PenNode> = {}
        if (handle.includes('e')) patch.width = Math.max(16, origW + dx)
        if (handle.includes('s')) patch.height = Math.max(16, origH + dy)
        if (handle.includes('w')) {
          const nw = Math.max(16, origW - dx)
          patch.width = nw
          patch.x = origX + (origW - nw)
        }
        if (handle.includes('n')) {
          const nh = Math.max(16, origH - dy)
          patch.height = nh
          patch.y = origY + (origH - nh)
        }
        currentDoc = { ...currentDoc, children: updateNodeInTree(currentDoc.children, node.id, patch) }
        renderCanvas()
      }
      const onUp = () => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        if (moved) {
          pushHistory(snapshot)
          renderInspector()
          if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
        }
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    },
    onDoubleClickText: (node, el) => {
      if (session?.readOnly) return
      const input = document.createElement('textarea')
      input.value = node.content ?? ''
      input.style.cssText =
        'position:absolute;top:0;left:0;min-width:140px;min-height:36px;width:100%;height:100%;background:rgba(15,15,20,0.92);color:#fff;' +
        'border:2px solid #6366f1;border-radius:4px;font:inherit;padding:4px 6px;resize:both;outline:none;z-index:80;'
      el.appendChild(input)
      input.focus()
      input.select()
      const finish = () => {
        const val = input.value
        input.remove()
        if (val !== node.content) {
          commitDoc({ ...currentDoc, children: updateNodeInTree(currentDoc.children, node.id, { content: val }) })
        }
      }
      input.addEventListener('blur', finish)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          input.value = node.content ?? ''
          finish()
        } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          finish()
        }
      })
    }
  })
}

function renderAll() {
  renderThemeControls()
  renderLeftPanel()
  renderCanvas()
  renderInspector()
  saveDocState()
}

function deleteSelected() {
  if (!selectedId || session?.readOnly) return
  const next = deleteNodeInTree(currentDoc.children, selectedId)
  selectedId = null
  commitDoc({ ...currentDoc, children: next })
}

function duplicateSelected() {
  if (!selectedId || session?.readOnly) return
  const node = findNodeById(currentDoc.children, selectedId)
  if (!node) return
  const copy = cloneNodeWithNewIds(node)
  copy.name = `${node.name || node.type} Copy`
  if (typeof copy.x === 'number') copy.x += 24
  if (typeof copy.y === 'number') copy.y += 24
  const parentInfo = findParentOf(currentDoc.children, selectedId)
  selectedId = copy.id
  commitDoc({
    ...currentDoc,
    children: insertNodeInTree(currentDoc.children, parentInfo?.parent?.id ?? null, copy)
  })
}

function createNodeAt(
  tool: ToolMode,
  cx: number,
  cy: number,
  w?: number,
  h?: number,
  targetParentId?: string | null
) {
  if (session?.readOnly) return
  const id = genId(tool)
  const hasSize = w !== undefined && h !== undefined && w >= 8 && h >= 8
  let node: PenNode
  if (tool === 'frame') {
    node = {
      id,
      type: 'frame',
      name: 'Frame',
      x: cx,
      y: cy,
      width: hasSize ? w : 360,
      height: hasSize ? h : 240,
      fill: '#ffffff',
      cornerRadius: 8,
      layout: 'none'
    }
  } else if (tool === 'rectangle') {
    node = {
      id,
      type: 'rectangle',
      name: 'Rectangle',
      x: cx,
      y: cy,
      width: hasSize ? w : 160,
      height: hasSize ? h : 100,
      fill: '#6366f1',
      cornerRadius: 8
    }
  } else if (tool === 'ellipse') {
    node = {
      id,
      type: 'ellipse',
      name: 'Ellipse',
      x: cx,
      y: cy,
      width: hasSize ? w : 120,
      height: hasSize ? h : 120,
      fill: '#ec4899'
    }
  } else if (tool === 'text') {
    node = {
      id,
      type: 'text',
      name: 'Text',
      x: cx,
      y: cy,
      content: 'Text',
      fontFamily: 'Inter',
      fontSize: 20,
      fill: '#111827',
      ...(hasSize ? { textGrowth: 'fixed-width', width: w } : {})
    }
  } else {
    node = {
      id,
      type: 'note',
      name: 'Note',
      x: cx,
      y: cy,
      width: hasSize ? w : 200,
      height: hasSize ? h : 150,
      content: 'Note…',
      color: '#FEE484'
    }
  }

  const resolvedParentId = targetParentId !== undefined ? targetParentId : null
  const targetParent = resolvedParentId ? findNodeById(currentDoc.children, resolvedParentId) : null
  if (targetParent && resolvedParentId) {
    expandedIds.add(resolvedParentId)
    if (targetParent.type === 'frame' && targetParent.layout !== 'none') {
      delete node.x
      delete node.y
    }
  }
  selectedId = id
  setTool('select')
  commitDoc({ ...currentDoc, children: insertNodeInTree(currentDoc.children, resolvedParentId, node) })
}

// Capture-phase drawing so clicking/dragging inside existing frames works
viewport.addEventListener(
  'mousedown',
  (e) => {
    if (e.button !== 0 || activeTool === 'select' || activeTool === 'hand' || spaceHeld) return
    e.preventDefault()
    e.stopPropagation()
    moreMenu.classList.remove('open')

    const vRect = viewport.getBoundingClientRect()
    const hitContainer = (e.target as HTMLElement | null)?.closest('.pen-type-frame, .pen-type-group') as HTMLElement | null
    const parentId = hitContainer?.dataset.nodeId ?? null
    const parentOriginRect = hitContainer ? hitContainer.getBoundingClientRect() : null

    const startClientX = e.clientX
    const startClientY = e.clientY

    const marquee = document.createElement('div')
    marquee.className = 'draw-marquee'
    marquee.style.left = `${startClientX - vRect.left}px`
    marquee.style.top = `${startClientY - vRect.top}px`
    marquee.style.width = '0px'
    marquee.style.height = '0px'
    viewport.appendChild(marquee)

    const onMove = (ev: MouseEvent) => {
      const left = Math.min(startClientX, ev.clientX) - vRect.left
      const top = Math.min(startClientY, ev.clientY) - vRect.top
      const width = Math.abs(ev.clientX - startClientX)
      const height = Math.abs(ev.clientY - startClientY)
      marquee.style.left = `${left}px`
      marquee.style.top = `${top}px`
      marquee.style.width = `${width}px`
      marquee.style.height = `${height}px`
    }

    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      marquee.remove()

      const minClientX = Math.min(startClientX, ev.clientX)
      const minClientY = Math.min(startClientY, ev.clientY)
      const w = Math.round(Math.abs(ev.clientX - startClientX) / zoom)
      const h = Math.round(Math.abs(ev.clientY - startClientY) / zoom)

      const cx = parentOriginRect
        ? Math.round((minClientX - parentOriginRect.left) / zoom)
        : Math.round((minClientX - vRect.left - panX) / zoom)
      const cy = parentOriginRect
        ? Math.round((minClientY - parentOriginRect.top) / zoom)
        : Math.round((minClientY - vRect.top - panY) / zoom)

      createNodeAt(activeTool, cx, cy, w, h, parentId)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  },
  { capture: true }
)

// Viewport pan, zoom & deselect
viewport.addEventListener('mousedown', (e) => {
  moreMenu.classList.remove('open')
  if (e.button === 1 || activeTool === 'hand' || spaceHeld) {
    e.preventDefault()
    viewport.classList.add('panning')
    const sx = e.clientX - panX
    const sy = e.clientY - panY
    const onMove = (ev: MouseEvent) => {
      panX = ev.clientX - sx
      panY = ev.clientY - sy
      applyTransform()
    }
    const onUp = () => {
      viewport.classList.remove('panning')
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return
  }

  if (e.button === 0) {
    selectedId = null
    renderAll()
  }
})

viewport.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) {
      const rect = viewport.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const factor = e.deltaY < 0 ? 1.1 : 0.9
      const nextZoom = Math.min(4, Math.max(0.15, zoom * factor))
      panX = mx - ((mx - panX) * nextZoom) / zoom
      panY = my - ((my - panY) * nextZoom) / zoom
      zoom = nextZoom
    } else if (e.shiftKey) {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      panX -= delta
    } else {
      panX -= e.deltaX
      panY -= e.deltaY
    }
    applyTransform()
  },
  { passive: false }
)

// Left tabs & collapse toggles
document.querySelectorAll('.left-tabs .tab-icon-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeLeftTab = (btn as HTMLElement).dataset.tab as LeftTab
    document.querySelectorAll('.left-tabs .tab-icon-btn').forEach((b) => b.classList.toggle('active', b === btn))
    saveUiState()
    renderLeftPanel()
  })
})

const btnExpandRight = document.getElementById('btn-expand-right')!
const zoomPill = document.getElementById('zoom-pill')!

function toggleLeftPanel() {
  panelLeft.classList.toggle('collapsed')
  saveUiState()
}
function toggleRightPanel() {
  const collapsed = panelRight.classList.toggle('collapsed')
  btnExpandRight.classList.toggle('visible', collapsed)
  zoomPill.classList.toggle('right-collapsed', collapsed)
  saveUiState()
}
document.getElementById('btn-toggle-layers')!.addEventListener('click', toggleLeftPanel)
document.getElementById('btn-toggle-right')!.addEventListener('click', toggleRightPanel)
btnExpandRight.addEventListener('click', toggleRightPanel)

// Tool rail
document.querySelectorAll('#tools [data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tool = (btn as HTMLElement).dataset.tool as ToolMode
    if (tool) setTool(tool)
  })
})
btnUndo.addEventListener('click', undo)
btnRedo.addEventListener('click', redo)
document.getElementById('btn-fit')!.addEventListener('click', fitToViewport)

const btnMore = document.getElementById('btn-more')!
btnMore.addEventListener('click', (e) => {
  e.stopPropagation()
  moreMenu.classList.toggle('open')
})

document.getElementById('btn-zoom-in')!.addEventListener('click', () => {
  zoom = Math.min(4, zoom * 1.2)
  applyTransform()
})
document.getElementById('btn-zoom-out')!.addEventListener('click', () => {
  zoom = Math.max(0.15, zoom / 1.2)
  applyTransform()
})
btnZoomReset.addEventListener('click', () => {
  zoom = 1
  panX = panelLeft.classList.contains('collapsed') ? 70 : 320
  panY = 40
  applyTransform()
})

async function saveExport(suggestedName: string, mimeType: string, data: string | ArrayBuffer) {
  try {
    if (orca.files) {
      const res = await orca.files.saveAs({ suggestedName, mimeType, data })
      showToast(res.status === 'saved' ? `Exported ${suggestedName}` : 'Export cancelled')
      return
    }
    const blob = new Blob([data], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = suggestedName
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${suggestedName}`)
  } catch (err) {
    showToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

document.getElementById('menu-export-svg')!.addEventListener('click', async () => {
  moreMenu.classList.remove('open')
  await saveExport('design.svg', 'image/svg+xml', exportStageToSvg(stage, zoom))
})

document.getElementById('menu-export-png')!.addEventListener('click', async () => {
  moreMenu.classList.remove('open')
  const svg = exportStageToSvg(stage, zoom)
  const img = new Image()
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  img.onload = async () => {
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, img.width * scale)
    canvas.height = Math.max(1, img.height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0)
    URL.revokeObjectURL(svgUrl)
    canvas.toBlob(async (blob) => {
      if (!blob) {
        showToast('PNG export failed')
        return
      }
      await saveExport('design.png', 'image/png', await blob.arrayBuffer())
    }, 'image/png')
  }
  img.onerror = () => {
    URL.revokeObjectURL(svgUrl)
    showToast('PNG export failed')
  }
  img.src = svgUrl
})

document.getElementById('menu-toggle-inspector')!.addEventListener('click', () => {
  moreMenu.classList.remove('open')
  toggleRightPanel()
})
document.getElementById('menu-fit')!.addEventListener('click', () => {
  moreMenu.classList.remove('open')
  fitToViewport()
})

window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (e.code === 'Space') {
    spaceHeld = true
    viewport.classList.add('tool-hand')
    return
  }
  const mod = e.metaKey || e.ctrlKey
  if (mod && e.key === '\\') {
    e.preventDefault()
    toggleLeftPanel()
    return
  }
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
    return
  }
  if (mod && e.key.toLowerCase() === 'd') {
    e.preventDefault()
    duplicateSelected()
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    deleteSelected()
    return
  }
  const keyTools: Record<string, ToolMode> = { v: 'select', h: 'hand', f: 'frame', r: 'rectangle', o: 'ellipse', t: 'text', n: 'note' }
  const mapped = keyTools[e.key.toLowerCase()]
  if (mapped && !mod) setTool(mapped)
})

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceHeld = false
    if (activeTool !== 'hand') viewport.classList.remove('tool-hand')
  }
})

function focusNodeInViewport(nodeId: string) {
  const el = stage.querySelector(`[data-node-id="${CSS.escape(nodeId)}"]`) as HTMLElement | null
  if (!el) return
  const vr = viewport.getBoundingClientRect()
  const er = el.getBoundingClientRect()
  const leftPad = panelLeft.classList.contains('collapsed') ? 50 : 280
  const rightPad = panelRight.classList.contains('collapsed') ? 40 : 270
  const centerX = vr.left + leftPad + (vr.width - leftPad - rightPad) / 2
  const centerY = vr.top + vr.height / 2
  panX += Math.round(centerX - (er.left + er.width / 2))
  panY += Math.round(centerY - (er.top + er.height / 2))
  applyTransform()
}

function fitToViewport() {
  if (!currentDoc.children.length) {
    zoom = 1
    panX = panelLeft.classList.contains('collapsed') ? 80 : 320
    panY = 40
    applyTransform()
    return
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const child of currentDoc.children) {
    const x = child.x ?? 0
    const y = child.y ?? 0
    const w = typeof child.width === 'number' ? child.width : 300
    const h = typeof child.height === 'number' ? child.height : 200
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + w)
    maxY = Math.max(maxY, y + h)
  }
  const leftPad = panelLeft.classList.contains('collapsed') ? 70 : 320
  const rightPad = panelRight.classList.contains('collapsed') ? 60 : 290
  const availW = Math.max(200, viewport.clientWidth - leftPad - rightPad)
  const availH = Math.max(200, viewport.clientHeight - 64)
  const contentW = Math.max(100, maxX - minX)
  const contentH = Math.max(100, maxY - minY)
  zoom = Math.min(1, Math.max(0.15, Math.min(availW / contentW, availH / contentH)))
  panX = Math.round(leftPad + (availW - contentW * zoom) / 2 - minX * zoom)
  panY = Math.round((viewport.clientHeight - contentH * zoom) / 2 - minY * zoom)
  applyTransform()
}

function loadFromText(text: string, isInitialLoad = false) {
  const parsed = parsePenDocument(text)
  let hasSavedView = false
  if (parsed.ok) {
    currentDoc = parsed.doc
    parseError = null
    initDefaultTheme(currentDoc)
    if (isInitialLoad) {
      hasSavedView = restoreDocState(currentDoc)
    } else if (selectedId && !findNodeById(currentDoc.children, selectedId)) {
      selectedId = null
    }
  } else {
    parseError = parsed.error
  }
  renderAll()
  if (isInitialLoad && !hasSavedView) {
    requestAnimationFrame(() => fitToViewport())
  }
}

async function ensureStableDocKey(): Promise<string> {
  if (!currentDoc.fileToken) {
    currentDoc = { ...currentDoc, fileToken: genId('doc') }
    if (session && !session.readOnly) {
      session.change(serializePenDocument(currentDoc))
      await session.flush().catch(() => {})
    }
  }
  return getDocStateKey(currentDoc)
}

restoreUiState()
chatBox = createChatBox({
  mount: app,
  getDocKey: () => getDocStateKey(currentDoc),
  ensureDocKey: ensureStableDocKey,
  getDocument: () => currentDoc,
  getSelectedNode: () => (selectedId ? findNodeById(currentDoc.children, selectedId) : null),
  isReadOnly: () => Boolean(session?.readOnly),
  onApplyDocument: (doc) => commitDoc(doc),
  onStateChange: () => saveUiState(),
  initialState: savedChatState
})
applyTransform()
session = await start()
loadFromText(session.value, true)
// Give the doc a stable key up front so chat history doesn't move when the design changes.
if (!session.readOnly && !currentDoc.fileToken) {
  const oldChatKey = `orca-pen-dev:chat:${getDocStateKey(currentDoc)}`
  const newChatKey = `orca-pen-dev:chat:${await ensureStableDocKey()}`
  try {
    const old = localStorage.getItem(oldChatKey)
    if (old && !localStorage.getItem(newChatKey)) localStorage.setItem(newChatKey, old)
  } catch {}
}
chatBox.syncSession()
session.onReplace((value) => loadFromText(value, false))
orca.on('theme', () => renderAll())
try {
  orca.plugin.on('pen.recentFilesChanged', () => {
    if (activeLeftTab === 'files') void renderFilesTab()
  })
} catch {}
