import type { ToolMode, ViewportHandle } from './viewport'
import { wireExportMenu } from './export'
import { wireKeyboardShortcuts } from './keyboard'

export interface ToolbarDeps {
  panelLeft: HTMLElement
  panelRight: HTMLElement
  btnExpandRight: HTMLElement
  zoomPill: HTMLElement
  viewportEl: HTMLElement
  stageEl: HTMLElement
  moreMenu: HTMLElement
  btnUndo: HTMLButtonElement
  btnRedo: HTMLButtonElement
  btnZoomReset: HTMLElement
  viewport: ViewportHandle
  getActiveTool: () => ToolMode
  setTool: (tool: ToolMode) => void
  setSpaceHeld: (held: boolean) => void
  undo: () => void
  redo: () => void
  duplicateSelected: () => void
  deleteSelected: () => void
  saveUiState: () => void
  showToast: (msg: string) => void
}

export function wireToolbar(deps: ToolbarDeps) {
  const toggleLeftPanel = () => {
    deps.panelLeft.classList.toggle('collapsed')
    deps.saveUiState()
  }

  const toggleRightPanel = () => {
    const collapsed = deps.panelRight.classList.toggle('collapsed')
    deps.btnExpandRight.classList.toggle('visible', collapsed)
    deps.zoomPill.classList.toggle('right-collapsed', collapsed)
    deps.saveUiState()
  }

  document.getElementById('btn-toggle-layers')!.addEventListener('click', toggleLeftPanel)
  document.getElementById('btn-toggle-right')!.addEventListener('click', toggleRightPanel)
  deps.btnExpandRight.addEventListener('click', toggleRightPanel)

  document.querySelectorAll('#tools [data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = (btn as HTMLElement).dataset.tool as ToolMode
      if (tool) deps.setTool(tool)
    })
  })
  deps.btnUndo.addEventListener('click', deps.undo)
  deps.btnRedo.addEventListener('click', deps.redo)
  document.getElementById('btn-fit')!.addEventListener('click', () => deps.viewport.fitToScreen())

  const btnMore = document.getElementById('btn-more')!
  btnMore.addEventListener('click', (e) => {
    e.stopPropagation()
    deps.moreMenu.classList.toggle('open')
  })

  document.getElementById('btn-zoom-in')!.addEventListener('click', () => {
    deps.viewport.setZoom(Math.min(4, deps.viewport.getZoom() * 1.2))
  })
  document.getElementById('btn-zoom-out')!.addEventListener('click', () => {
    deps.viewport.setZoom(Math.max(0.15, deps.viewport.getZoom() / 1.2))
  })
  deps.btnZoomReset.addEventListener('click', () => {
    deps.viewport.resetZoom()
    deps.viewport.setPan(deps.panelLeft.classList.contains('collapsed') ? 70 : 320, 40)
  })

  wireExportMenu(deps.moreMenu, deps.stageEl, () => deps.viewport.getZoom(), deps.showToast)

  document.getElementById('menu-toggle-inspector')!.addEventListener('click', () => {
    deps.moreMenu.classList.remove('open')
    toggleRightPanel()
  })
  document.getElementById('menu-fit')!.addEventListener('click', () => {
    deps.moreMenu.classList.remove('open')
    deps.viewport.fitToScreen()
  })

  wireKeyboardShortcuts({
    viewportEl: deps.viewportEl,
    getActiveTool: deps.getActiveTool,
    setSpaceHeld: deps.setSpaceHeld,
    toggleLeftPanel,
    undo: deps.undo,
    redo: deps.redo,
    duplicateSelected: deps.duplicateSelected,
    deleteSelected: deps.deleteSelected,
    setTool: deps.setTool
  })
}
