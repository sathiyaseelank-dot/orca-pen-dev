import { findNodeById, genId, parsePenDocument, serializePenDocument, type PenDocument, type ThemeMap } from './pen-model'
import { start } from './sync'
import { initDefaultTheme } from './theme'
import { getDocStateKey } from './ui-state'

export function wireLeftResizer(panelLeft: HTMLElement, onResizeEnd: () => void) {
  const leftResizer = panelLeft.querySelector('#panel-left-resizer') as HTMLElement | null
  if (!leftResizer) return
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
      onResizeEnd()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  })
}

export interface DocSyncDeps {
  getCurrentDoc: () => PenDocument
  setCurrentDoc: (doc: PenDocument) => void
  setParseError: (err: string | null) => void
  getSelectedId: () => string | null
  setSelectedId: (id: string | null) => void
  getActiveTheme: () => ThemeMap
  restoreDocState: (doc: PenDocument) => boolean
  renderAll: () => void
  fitToScreen: () => void
  setSession: (sess: Awaited<ReturnType<typeof start>>) => void
  getSession: () => Awaited<ReturnType<typeof start>> | null
  onChatSync: () => void
}

export function createDocSync(deps: DocSyncDeps) {
  const loadFromText = (text: string, isInitialLoad = false) => {
    const parsed = parsePenDocument(text)
    let hasSavedView = false
    if (parsed.ok) {
      deps.setCurrentDoc(parsed.doc)
      deps.setParseError(null)
      initDefaultTheme(parsed.doc, deps.getActiveTheme())
      if (isInitialLoad) {
        hasSavedView = deps.restoreDocState(parsed.doc)
      } else {
        const sel = deps.getSelectedId()
        if (sel && !findNodeById(parsed.doc.children, sel)) {
          deps.setSelectedId(null)
        }
      }
    } else {
      deps.setParseError(parsed.error)
    }
    deps.renderAll()
    if (isInitialLoad && !hasSavedView) {
      requestAnimationFrame(() => deps.fitToScreen())
    }
  }

  const ensureStableDocKey = async (): Promise<string> => {
    let doc = deps.getCurrentDoc()
    if (!doc.fileToken) {
      doc = { ...doc, fileToken: genId('doc') }
      deps.setCurrentDoc(doc)
      const sess = deps.getSession()
      if (sess && !sess.readOnly) {
        sess.change(serializePenDocument(doc))
        await sess.flush().catch(() => {})
      }
    }
    return getDocStateKey(doc)
  }

  start().then(async (sess) => {
    deps.setSession(sess)
    loadFromText(sess.value, true)
    if (!sess.readOnly && !deps.getCurrentDoc().fileToken) {
      const oldChatKey = `orca-pen-dev:chat:${getDocStateKey(deps.getCurrentDoc())}`
      const newChatKey = `orca-pen-dev:chat:${await ensureStableDocKey()}`
      try {
        const old = localStorage.getItem(oldChatKey)
        if (old && !localStorage.getItem(newChatKey)) localStorage.setItem(newChatKey, old)
      } catch {}
    }
    deps.onChatSync()
    sess.onReplace((value) => loadFromText(value, false))
  })

  return { ensureStableDocKey }
}
