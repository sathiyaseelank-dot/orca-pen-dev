import { TOOL_ICONS } from './icons'

export function buildEditorShell(): HTMLElement {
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
        <button class="tab-icon-btn" data-tab="ai" title="AI Assistant"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg></button>
      </div>
      <div class="left-section-title">
        <span id="left-title">Layers</span>
        <span id="layer-count" style="font-size:11px;opacity:0.55;">0</span>
      </div>
      <div class="tree-list" id="tree-list"></div>
      <div id="ai-panel-mount" style="display:none;flex:1;min-height:0;flex-direction:column;"></div>
      <div class="panel-left-resizer" id="panel-left-resizer" title="Drag to resize"></div>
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
  const statusToast = document.getElementById('status-toast')!
  let toastTimer: number | undefined
  const showToast = (msg: string) => {
    statusToast.textContent = msg
    statusToast.classList.add('visible')
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => statusToast.classList.remove('visible'), 2200)
  }

  return {
    app,
    viewportEl: document.getElementById('viewport')!,
    stageEl: document.getElementById('stage')!,
    panelLeft: document.getElementById('panel-left')!,
    panelRight: document.getElementById('panel-right')!,
    leftTitle: document.getElementById('left-title')!,
    treeList: document.getElementById('tree-list')!,
    layerCount: document.getElementById('layer-count')!,
    propsTitle: document.getElementById('props-title')!,
    propsBody: document.getElementById('props-body')!,
    btnUndo: document.getElementById('btn-undo') as HTMLButtonElement,
    btnRedo: document.getElementById('btn-redo') as HTMLButtonElement,
    btnZoomReset: document.getElementById('btn-zoom-reset')!,
    themeControls: document.getElementById('theme-controls')!,
    moreMenu: document.getElementById('more-menu')!,
    statusToast,
    btnExpandRight: document.getElementById('btn-expand-right')!,
    zoomPill: document.getElementById('zoom-pill')!,
    showToast
  }
}
