import { findNodeById, type PenDocument, type ThemeMap } from './pen-model'
import type { LeftTab } from './left-panel'
import type { ChatBoxHandle } from './chat-box'

const UI_STATE_KEY = 'orca-pen-dev:ui'

export function getDocStateKey(doc: PenDocument): string {
  if (doc.fileToken) return `orca-pen-dev:doc:${doc.fileToken}`
  const firstId = doc.children[0]?.id ?? 'empty'
  const firstName = doc.children[0]?.name ?? ''
  return `orca-pen-dev:doc:${firstId}:${firstName}:${doc.children.length}`
}

export interface UiStateDeps {
  panelLeft: HTMLElement
  panelRight: HTMLElement
  btnExpandRight: HTMLElement
  zoomPill: HTMLElement
  getActiveLeftTab: () => LeftTab
  setActiveLeftTab: (tab: LeftTab) => void
  getChatBox: () => ChatBoxHandle | null
  getSavedChatState: () => { agentId?: string; model?: string; executionMode?: 'canvas' | 'terminal' }
  setSavedChatState: (st: { agentId?: string; model?: string; executionMode?: 'canvas' | 'terminal' }) => void
}

export function createUiStatePersistence(deps: UiStateDeps) {
  const saveUiState = () => {
    try {
      const chatBox = deps.getChatBox()
      const chatState = chatBox ? chatBox.getState() : deps.getSavedChatState()
      localStorage.setItem(
        UI_STATE_KEY,
        JSON.stringify({
          leftCollapsed: deps.panelLeft.classList.contains('collapsed'),
          rightCollapsed: deps.panelRight.classList.contains('collapsed'),
          leftWidth: deps.panelLeft.style.width || '',
          activeLeftTab: deps.getActiveLeftTab(),
          ...chatState
        })
      )
    } catch {}
  }

  const restoreUiState = () => {
    try {
      const raw = localStorage.getItem(UI_STATE_KEY)
      if (raw) {
        const st = JSON.parse(raw) as {
          leftCollapsed?: boolean
          rightCollapsed?: boolean
          leftWidth?: string
          activeLeftTab?: LeftTab
          agentId?: string
          model?: string
          executionMode?: 'canvas' | 'terminal'
        }
        deps.panelLeft.classList.toggle('collapsed', Boolean(st.leftCollapsed))
        if (st.leftWidth) deps.panelLeft.style.width = st.leftWidth
        deps.panelRight.classList.toggle('collapsed', Boolean(st.rightCollapsed))
        deps.btnExpandRight.classList.toggle('visible', Boolean(st.rightCollapsed))
        deps.zoomPill.classList.toggle('right-collapsed', Boolean(st.rightCollapsed))
        if (st.activeLeftTab) {
          deps.setActiveLeftTab(st.activeLeftTab)
          document.querySelectorAll('.left-tabs .tab-icon-btn').forEach((b) => {
            b.classList.toggle('active', (b as HTMLElement).dataset.tab === st.activeLeftTab)
          })
        }
        deps.setSavedChatState({ agentId: st.agentId, model: st.model, executionMode: st.executionMode })
      }
    } catch {}
  }

  return { saveUiState, restoreUiState }
}

export interface DocStateDeps {
  getCurrentDoc: () => PenDocument
  getZoom: () => number
  setZoom: (z: number) => void
  getPan: () => { x: number; y: number }
  setPan: (x: number, y: number) => void
  getSelectedId: () => string | null
  setSelectedId: (id: string | null) => void
  expandedIds: Set<string>
  getActiveTheme: () => ThemeMap
  setActiveTheme: (t: ThemeMap) => void
}

export function createDocStatePersistence(deps: DocStateDeps) {
  let saveStateTimer: number | undefined

  const saveDocState = () => {
    clearTimeout(saveStateTimer)
    saveStateTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          getDocStateKey(deps.getCurrentDoc()),
          JSON.stringify({
            zoom: deps.getZoom(),
            panX: deps.getPan().x,
            panY: deps.getPan().y,
            selectedId: deps.getSelectedId(),
            expandedIds: Array.from(deps.expandedIds),
            activeTheme: deps.getActiveTheme()
          })
        )
      } catch {}
    }, 120)
  }

  const restoreDocState = (doc: PenDocument): boolean => {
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
      if (typeof st.zoom === 'number' && Number.isFinite(st.zoom)) deps.setZoom(st.zoom)
      if (
        typeof st.panX === 'number' &&
        Number.isFinite(st.panX) &&
        typeof st.panY === 'number' &&
        Number.isFinite(st.panY)
      ) {
        deps.setPan(st.panX, st.panY)
      }
      if (Array.isArray(st.expandedIds)) {
        deps.expandedIds.clear()
        for (const id of st.expandedIds) deps.expandedIds.add(id)
      }
      if (st.selectedId && findNodeById(doc.children, st.selectedId)) {
        deps.setSelectedId(st.selectedId)
      }
      if (st.activeTheme && typeof st.activeTheme === 'object') {
        deps.setActiveTheme({ ...deps.getActiveTheme(), ...st.activeTheme })
      }
      return true
    } catch {
      return false
    }
  }

  return { saveDocState, restoreDocState }
}
