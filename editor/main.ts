import { createChatBox, type ChatBoxHandle } from './chat-box'
import { TOOL_ICONS } from './icons'
import { createInspector, type InspectorHandle } from './inspector'
import { createLeftPanel, type LeftPanelHandle, type LeftTab } from './left-panel'
import {
  cloneNodeWithNewIds,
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
  type ThemeMap
} from './pen-model'
import { exportStageToSvg } from './renderer'
import { injectEditorStyles } from './styles'
import { start } from './sync'
import { createViewport, type ToolMode, type ViewportHandle } from './viewport'

declare const orca: {
  files?: {
    saveAs: (opts: { suggestedName: string; mimeType: string; data: string | ArrayBuffer }) => Promise<{ status: 'saved' | 'cancelled' }>
  }
  on: (event: string, cb: () => void) => void
  plugin: {
    request: (method: string, params?: unknown) => Promise<unknown>
    on: (event: string, cb: () => void) => void
  }
}

// 1. Inject Styles
injectEditorStyles()

// 2. Build DOM Shell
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

// 3. Query Elements
const viewportEl = document.getElementById('viewport')!
const stageEl = document.getElementById('stage')!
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
const btnExpandRight = document.getElementById('btn-expand-right')!
const zoomPill = document.getElementById('zoom-pill')!

// 4. Editor State
let currentDoc: PenDocument = createEmptyPenDocument()
let selectedId: string | null = null
let activeTool: ToolMode = 'select'
let activeLeftTab: LeftTab = 'layers'
let activeTheme: ThemeMap = {}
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
          zoom: viewport.getZoom(),
          panX: viewport.getPan().x,
          panY: viewport.getPan().y,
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
    if (typeof st.zoom === 'number' && Number.isFinite(st.zoom)) viewport.setZoom(st.zoom)
    if (
      typeof st.panX === 'number' &&
      Number.isFinite(st.panX) &&
      typeof st.panY === 'number' &&
      Number.isFinite(st.panY)
    ) {
      viewport.setPan(st.panX, st.panY)
    }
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
    viewport.applyTransform()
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
  viewportEl.classList.toggle('tool-hand', tool === 'hand')
  viewportEl.classList.toggle('tool-create', tool !== 'select' && tool !== 'hand')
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

// 5. Instantiate Modules
let leftPanel: LeftPanelHandle
let inspector: InspectorHandle
let viewport: ViewportHandle

leftPanel = createLeftPanel({
  panelLeft,
  leftTitle,
  layerCount,
  treeList,
  getDocument: () => currentDoc,
  getSelectedId: () => selectedId,
  getActiveTab: () => activeLeftTab,
  getExpandedIds: () => expandedIds,
  isReadOnly: () => Boolean(session?.readOnly),
  onSelectNode: (id) => {
    selectedId = id
    if (id) leftPanel.expandAncestors(id)
    renderAll()
  },
  onFocusNode: (id) => viewport.focusNode(id),
  onCommitDoc: (doc) => commitDoc(doc),
  onSaveDocState: () => saveDocState(),
  onTabChange: (tab) => {
    activeLeftTab = tab
    saveUiState()
  }
})

inspector = createInspector({
  propsTitle,
  propsBody,
  getDocument: () => currentDoc,
  getSelectedId: () => selectedId,
  getActiveTheme: () => activeTheme,
  isReadOnly: () => Boolean(session?.readOnly),
  onPatchNode: (patch) => {
    if (!selectedId) return
    commitDoc({ ...currentDoc, children: updateNodeInTree(currentDoc.children, selectedId, patch) })
  },
  onDeleteSelected: deleteSelected,
  onDuplicateSelected: duplicateSelected
})

viewport = createViewport({
  viewport: viewportEl,
  stage: stageEl,
  btnZoomReset,
  panelLeft,
  panelRight,
  getDocument: () => currentDoc,
  getSelectedId: () => selectedId,
  getActiveTheme: () => activeTheme,
  getActiveTool: () => activeTool,
  isSpaceHeld: () => spaceHeld,
  isReadOnly: () => Boolean(session?.readOnly),
  getParseError: () => parseError,
  onSelectNode: (id) => {
    selectedId = id
    if (id) leftPanel.expandAncestors(id)
    renderAll()
  },
  onCommitDoc: (doc, recordHistory) => commitDoc(doc, recordHistory),
  onPushHistory: (snapshot) => pushHistory(snapshot),
  onExpandParent: (parentId) => expandedIds.add(parentId),
  onResetTool: () => setTool('select'),
  onSaveDocState: () => saveDocState(),
  onCloseMoreMenu: () => moreMenu.classList.remove('open'),
  onRenderInspector: () => inspector.render(),
  onSyncExternalChange: () => {
    if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
  }
})

function renderAll() {
  renderThemeControls()
  leftPanel.render()
  viewport.renderCanvas()
  inspector.render()
  saveDocState()
}

// 6. Navigation and Panels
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
document.getElementById('btn-fit')!.addEventListener('click', () => viewport.fitToScreen())

const btnMore = document.getElementById('btn-more')!
btnMore.addEventListener('click', (e) => {
  e.stopPropagation()
  moreMenu.classList.toggle('open')
})

document.getElementById('btn-zoom-in')!.addEventListener('click', () => {
  viewport.setZoom(Math.min(4, viewport.getZoom() * 1.2))
})
document.getElementById('btn-zoom-out')!.addEventListener('click', () => {
  viewport.setZoom(Math.max(0.15, viewport.getZoom() / 1.2))
})
btnZoomReset.addEventListener('click', () => {
  viewport.resetZoom()
  viewport.setPan(panelLeft.classList.contains('collapsed') ? 70 : 320, 40)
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
  await saveExport('design.svg', 'image/svg+xml', exportStageToSvg(stageEl, viewport.getZoom()))
})

document.getElementById('menu-export-png')!.addEventListener('click', async () => {
  moreMenu.classList.remove('open')
  const svg = exportStageToSvg(stageEl, viewport.getZoom())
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
  viewport.fitToScreen()
})

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (e.code === 'Space') {
    spaceHeld = true
    viewportEl.classList.add('tool-hand')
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
  const keyTools: Record<string, ToolMode> = {
    v: 'select',
    h: 'hand',
    f: 'frame',
    r: 'rectangle',
    o: 'ellipse',
    t: 'text',
    n: 'note'
  }
  const mapped = keyTools[e.key.toLowerCase()]
  if (mapped && !mod) setTool(mapped)
})

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceHeld = false
    if (activeTool !== 'hand') viewportEl.classList.remove('tool-hand')
  }
})

// 7. Session Document Sync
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
    requestAnimationFrame(() => viewport.fitToScreen())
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
  mount: panelLeft.querySelector('#ai-panel-mount') as HTMLElement,
  getDocKey: () => getDocStateKey(currentDoc),
  ensureDocKey: ensureStableDocKey,
  getDocument: () => currentDoc,
  getSelectedNode: () => (selectedId ? findNodeById(currentDoc.children, selectedId) : null),
  isReadOnly: () => Boolean(session?.readOnly),
  onApplyDocument: (doc) => commitDoc(doc),
  onStateChange: () => saveUiState(),
  initialState: savedChatState
})

const leftResizer = panelLeft.querySelector('#panel-left-resizer') as HTMLElement | null
if (leftResizer) {
  leftResizer.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = panelLeft.getBoundingClientRect().width
    panelLeft.classList.add('resizing')
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(220, Math.min(560, startWidth + (ev.clientX - startX)))
      panelLeft.style.width = `${next}px`
    }
    const onUp = () => {
      panelLeft.classList.remove('resizing')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  })
}
viewport.applyTransform()

// Initialize Sync Session
start().then(async (sess) => {
  session = sess
  loadFromText(session.value, true)
  if (!session.readOnly && !currentDoc.fileToken) {
    const oldChatKey = `orca-pen-dev:chat:${getDocStateKey(currentDoc)}`
    const newChatKey = `orca-pen-dev:chat:${await ensureStableDocKey()}`
    try {
      const old = localStorage.getItem(oldChatKey)
      if (old && !localStorage.getItem(newChatKey)) localStorage.setItem(newChatKey, old)
    } catch {}
  }
  chatBox?.syncSession()
  session.onReplace((value) => loadFromText(value, false))
})

orca.on('theme', () => renderAll())
try {
  orca.plugin.on('pen.recentFilesChanged', () => {
    if (activeLeftTab === 'files') leftPanel.setTab('files')
  })
} catch {}
