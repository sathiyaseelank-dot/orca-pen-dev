import type { ToolMode } from './viewport'

export interface KeyboardDeps {
  viewportEl: HTMLElement
  getActiveTool: () => ToolMode
  setSpaceHeld: (held: boolean) => void
  toggleLeftPanel: () => void
  undo: () => void
  redo: () => void
  duplicateSelected: () => void
  deleteSelected: () => void
  setTool: (tool: ToolMode) => void
}

export function wireKeyboardShortcuts(deps: KeyboardDeps) {
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    if (e.code === 'Space') {
      deps.setSpaceHeld(true)
      deps.viewportEl.classList.add('tool-hand')
      return
    }
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key === '\\') {
      e.preventDefault()
      deps.toggleLeftPanel()
      return
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) deps.redo()
      else deps.undo()
      return
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      deps.duplicateSelected()
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      deps.deleteSelected()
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
    if (mapped && !mod) deps.setTool(mapped)
  })

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      deps.setSpaceHeld(false)
      if (deps.getActiveTool() !== 'hand') deps.viewportEl.classList.remove('tool-hand')
    }
  })
}
