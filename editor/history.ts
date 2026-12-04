import {
  cloneNodeWithNewIds,
  deleteNodeInTree,
  findNodeById,
  findParentOf,
  insertNodeInTree,
  serializePenDocument,
  type PenDocument
} from './pen-model'

export interface DocHistoryDeps {
  btnUndo: HTMLButtonElement
  btnRedo: HTMLButtonElement
  getCurrentDoc: () => PenDocument
  setCurrentDoc: (doc: PenDocument) => void
  setParseError: (err: string | null) => void
  getSelectedId: () => string | null
  setSelectedId: (id: string | null) => void
  isReadOnly: () => boolean
  onSessionChange: (serialized: string) => void
  renderAll: () => void
}

export function createDocHistory(deps: DocHistoryDeps) {
  const undoStack: PenDocument[] = []
  const redoStack: PenDocument[] = []

  const updateHistoryButtons = () => {
    deps.btnUndo.disabled = undoStack.length === 0
    deps.btnRedo.disabled = redoStack.length === 0
  }

  const pushHistory = (prev: PenDocument) => {
    undoStack.push(structuredClone(prev))
    if (undoStack.length > 50) undoStack.shift()
    redoStack.length = 0
    updateHistoryButtons()
  }

  const commitDoc = (nextDoc: PenDocument, recordHistory = true) => {
    if (recordHistory) pushHistory(deps.getCurrentDoc())
    deps.setCurrentDoc(nextDoc)
    deps.setParseError(null)
    deps.renderAll()
    if (!deps.isReadOnly()) {
      deps.onSessionChange(serializePenDocument(nextDoc))
    }
  }

  const undo = () => {
    const prev = undoStack.pop()
    if (!prev) return
    redoStack.push(structuredClone(deps.getCurrentDoc()))
    deps.setCurrentDoc(prev)
    updateHistoryButtons()
    deps.renderAll()
    if (!deps.isReadOnly()) deps.onSessionChange(serializePenDocument(prev))
  }

  const redo = () => {
    const next = redoStack.pop()
    if (!next) return
    undoStack.push(structuredClone(deps.getCurrentDoc()))
    deps.setCurrentDoc(next)
    updateHistoryButtons()
    deps.renderAll()
    if (!deps.isReadOnly()) deps.onSessionChange(serializePenDocument(next))
  }

  const deleteSelected = () => {
    const selectedId = deps.getSelectedId()
    if (!selectedId || deps.isReadOnly()) return
    const doc = deps.getCurrentDoc()
    const next = deleteNodeInTree(doc.children, selectedId)
    deps.setSelectedId(null)
    commitDoc({ ...doc, children: next })
  }

  const duplicateSelected = () => {
    const selectedId = deps.getSelectedId()
    if (!selectedId || deps.isReadOnly()) return
    const doc = deps.getCurrentDoc()
    const node = findNodeById(doc.children, selectedId)
    if (!node) return
    const copy = cloneNodeWithNewIds(node)
    copy.name = `${node.name || node.type} Copy`
    if (typeof copy.x === 'number') copy.x += 24
    if (typeof copy.y === 'number') copy.y += 24
    const parentInfo = findParentOf(doc.children, selectedId)
    deps.setSelectedId(copy.id)
    commitDoc({
      ...doc,
      children: insertNodeInTree(doc.children, parentInfo?.parent?.id ?? null, copy)
    })
  }

  return { updateHistoryButtons, commitDoc, undo, redo, deleteSelected, duplicateSelected }
}
