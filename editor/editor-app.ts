import { createChatBox, type ChatBoxHandle } from './chat-box'
import { createInspector, type InspectorHandle } from './inspector'
import { createLeftPanel, type LeftPanelHandle, type LeftTab } from './left-panel'
import {
  createEmptyPenDocument,
  findNodeById,
  updateNodeInTree,
  type PenDocument,
  type ThemeMap
} from './pen-model'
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

import { buildEditorShell } from './layout'
import { renderThemeControls } from './theme'
import { createDocStatePersistence, createUiStatePersistence, getDocStateKey } from './ui-state'
import { createDocSync, wireLeftResizer } from './doc-sync'
import { createDocHistory } from './history'
import { wireToolbar } from './toolbar'

export function initEditorApp() {
// 2. Build DOM Shell & Query Elements
const ui = buildEditorShell()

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
let saveStateTimer: number | undefined

let chatBox: ChatBoxHandle | null = null
let savedChatState: { agentId?: string; model?: string; executionMode?: 'canvas' | 'terminal' } = {}

const { saveUiState, restoreUiState } = createUiStatePersistence({
  panelLeft: ui.panelLeft,
  panelRight: ui.panelRight,
  btnExpandRight: ui.btnExpandRight,
  zoomPill: ui.zoomPill,
  getActiveLeftTab: () => activeLeftTab,
  setActiveLeftTab: (tab) => {
    activeLeftTab = tab
  },
  getChatBox: () => chatBox,
  getSavedChatState: () => savedChatState,
  setSavedChatState: (st) => {
    savedChatState = st
  }
})

const { saveDocState, restoreDocState } = createDocStatePersistence({
  getCurrentDoc: () => currentDoc,
  getZoom: () => viewport.getZoom(),
  setZoom: (z) => viewport.setZoom(z),
  getPan: () => viewport.getPan(),
  setPan: (x, y) => viewport.setPan(x, y),
  getSelectedId: () => selectedId,
  setSelectedId: (id) => {
    selectedId = id
  },
  expandedIds,
  getActiveTheme: () => activeTheme,
  setActiveTheme: (t) => {
    activeTheme = t
  }
})

const { updateHistoryButtons, commitDoc, undo, redo, deleteSelected, duplicateSelected } = createDocHistory({
  btnUndo: ui.btnUndo,
  btnRedo: ui.btnRedo,
  getCurrentDoc: () => currentDoc,
  setCurrentDoc: (doc) => {
    currentDoc = doc
  },
  setParseError: (err) => {
    parseError = err
  },
  getSelectedId: () => selectedId,
  setSelectedId: (id) => {
    selectedId = id
  },
  isReadOnly: () => Boolean(session?.readOnly),
  onSessionChange: (serialized) => session?.change(serialized),
  renderAll: () => renderAll()
})

function setTool(tool: ToolMode) {
  activeTool = tool
  document.querySelectorAll('#tools [data-tool]').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.tool === tool)
  })
  ui.viewportEl.classList.toggle('tool-hand', tool === 'hand')
  ui.viewportEl.classList.toggle('tool-create', tool !== 'select' && tool !== 'hand')
}

// 5. Instantiate Modules
let leftPanel: LeftPanelHandle
let inspector: InspectorHandle
let viewport: ViewportHandle

leftPanel = createLeftPanel({
  panelLeft: ui.panelLeft,
  leftTitle: ui.leftTitle,
  layerCount: ui.layerCount,
  treeList: ui.treeList,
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
  propsTitle: ui.propsTitle,
  propsBody: ui.propsBody,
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
  viewport: ui.viewportEl,
  stage: ui.stageEl,
  btnZoomReset: ui.btnZoomReset,
  panelLeft: ui.panelLeft,
  panelRight: ui.panelRight,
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
  onCloseMoreMenu: () => ui.moreMenu.classList.remove('open'),
  onRenderInspector: () => inspector.render(),
  onSyncExternalChange: () => {
    if (session && !session.readOnly) session.change(serializePenDocument(currentDoc))
  }
})

function renderAll() {
  renderThemeControls(ui.themeControls, currentDoc, activeTheme, () => renderAll())
  leftPanel.render()
  viewport.renderCanvas()
  inspector.render()
  saveDocState()
}

// 6. Navigation and Panels
wireToolbar({
  panelLeft: ui.panelLeft,
  panelRight: ui.panelRight,
  btnExpandRight: ui.btnExpandRight,
  zoomPill: ui.zoomPill,
  viewportEl: ui.viewportEl,
  stageEl: ui.stageEl,
  moreMenu: ui.moreMenu,
  btnUndo: ui.btnUndo,
  btnRedo: ui.btnRedo,
  btnZoomReset: ui.btnZoomReset,
  viewport,
  getActiveTool: () => activeTool,
  setTool,
  setSpaceHeld: (held) => {
    spaceHeld = held
  },
  undo,
  redo,
  duplicateSelected,
  deleteSelected,
  saveUiState,
  showToast: ui.showToast
})

// 7. Session Document Sync
const { ensureStableDocKey } = createDocSync({
  getCurrentDoc: () => currentDoc,
  setCurrentDoc: (doc) => {
    currentDoc = doc
  },
  setParseError: (err) => {
    parseError = err
  },
  getSelectedId: () => selectedId,
  setSelectedId: (id) => {
    selectedId = id
  },
  getActiveTheme: () => activeTheme,
  restoreDocState,
  renderAll,
  fitToScreen: () => viewport.fitToScreen(),
  setSession: (sess) => {
    session = sess
  },
  getSession: () => session,
  onChatSync: () => chatBox?.syncSession()
})

restoreUiState()
window.addEventListener('focus', () => restoreUiState())
chatBox = createChatBox({
  mount: ui.panelLeft.querySelector('#ai-panel-mount') as HTMLElement,
  getDocKey: () => getDocStateKey(currentDoc),
  ensureDocKey: ensureStableDocKey,
  getDocument: () => currentDoc,
  getSelectedNode: () => (selectedId ? findNodeById(currentDoc.children, selectedId) : null),
  isReadOnly: () => Boolean(session?.readOnly),
  onApplyDocument: (doc) => commitDoc(doc),
  onStateChange: () => saveUiState(),
  initialState: savedChatState
})

wireLeftResizer(ui.panelLeft, saveUiState)
viewport.applyTransform()

orca.on('theme', () => renderAll())
try {
  orca.plugin.on('pen.recentFilesChanged', () => {
    if (activeLeftTab === 'files') leftPanel.setTab('files')
  })
} catch {}
}
