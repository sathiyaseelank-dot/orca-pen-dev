import {
  findNodeById,
  findParentOf,
  genId,
  insertNodeInTree,
  updateNodeInTree,
  type PenDocument,
  type PenNode,
  type ThemeMap
} from './pen-model'
import { renderDocumentToCanvas } from './renderer'

export type ToolMode = 'select' | 'hand' | 'frame' | 'rectangle' | 'ellipse' | 'text' | 'note'

export interface ViewportDeps {
  viewport: HTMLElement
  stage: HTMLElement
  btnZoomReset: HTMLElement
  panelLeft: HTMLElement
  panelRight: HTMLElement
  getDocument: () => PenDocument
  getSelectedId: () => string | null
  getActiveTheme: () => ThemeMap
  getActiveTool: () => ToolMode
  isSpaceHeld: () => boolean
  isReadOnly: () => boolean
  getParseError: () => string | null
  onSelectNode: (id: string | null) => void
  onCommitDoc: (nextDoc: PenDocument, recordHistory?: boolean) => void
  onPushHistory: (snapshot: PenDocument) => void
  onExpandParent: (parentId: string) => void
  onResetTool: () => void
  onSaveDocState: () => void
  onCloseMoreMenu: () => void
  onRenderInspector: () => void
  onSyncExternalChange?: () => void
}

export interface ViewportHandle {
  renderCanvas: () => void
  applyTransform: () => void
  focusNode: (id: string) => void
  fitToScreen: () => void
  getZoom: () => number
  setZoom: (z: number) => void
  getPan: () => { x: number; y: number }
  setPan: (x: number, y: number) => void
  resetZoom: () => void
}

export function createViewport(deps: ViewportDeps): ViewportHandle {
  const {
    viewport,
    stage,
    btnZoomReset,
    panelLeft,
    panelRight,
    getDocument,
    getSelectedId,
    getActiveTheme,
    getActiveTool,
    isSpaceHeld,
    isReadOnly,
    getParseError,
    onSelectNode,
    onCommitDoc,
    onPushHistory,
    onExpandParent,
    onResetTool,
    onSaveDocState,
    onCloseMoreMenu,
    onRenderInspector,
    onSyncExternalChange
  } = deps

  let zoom = 1
  let panX = 300
  let panY = 40

  const applyTransform = () => {
    stage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`
    viewport.style.backgroundPosition = `${panX}px ${panY}px`
    viewport.style.backgroundSize = `${20 * zoom}px ${20 * zoom}px`
    btnZoomReset.textContent = `${Math.round(zoom * 100)}%`
    onSaveDocState()
  }

  const createNodeAt = (
    tool: ToolMode,
    cx: number,
    cy: number,
    w?: number,
    h?: number,
    targetParentId?: string | null
  ) => {
    if (isReadOnly()) return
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

    const doc = getDocument()
    const resolvedParentId = targetParentId !== undefined ? targetParentId : null
    const targetParent = resolvedParentId ? findNodeById(doc.children, resolvedParentId) : null
    if (targetParent && resolvedParentId) {
      onExpandParent(resolvedParentId)
      if (targetParent.type === 'frame' && targetParent.layout !== 'none') {
        delete node.x
        delete node.y
      }
    }
    onCommitDoc({ ...doc, children: insertNodeInTree(doc.children, resolvedParentId, node) })
    onSelectNode(id)
    onResetTool()
  }

  const renderCanvas = () => {
    viewport.querySelector('.error-banner')?.remove()
    const parseError = getParseError()
    if (parseError) {
      const err = document.createElement('div')
      err.className = 'error-banner'
      err.textContent = `Invalid .pen JSON: ${parseError}`
      viewport.appendChild(err)
    }

    const doc = getDocument()
    const activeTheme = getActiveTheme()
    const selectedId = getSelectedId()

    renderDocumentToCanvas(stage, doc, activeTheme, {
      selectedId,
      onSelect: (id) => {
        onSelectNode(id)
      },
      onStartDrag: (node, startEvent) => {
        const activeTool = getActiveTool()
        if (activeTool !== 'select' || isSpaceHeld() || isReadOnly()) return
        const parentInfo = findParentOf(doc.children, node.id)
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
        const snapshot = structuredClone(getDocument())
        let workingDoc = getDocument()

        const onMove = (ev: MouseEvent) => {
          const dx = Math.round((ev.clientX - startX) / zoom)
          const dy = Math.round((ev.clientY - startY) / zoom)
          if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return
          moved = true
          workingDoc = {
            ...workingDoc,
            children: updateNodeInTree(workingDoc.children, node.id, { x: origX + dx, y: origY + dy })
          }
          onCommitDoc(workingDoc, false)
          renderCanvas()
        }
        const onUp = () => {
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
          if (moved) {
            onPushHistory(snapshot)
            onRenderInspector()
            if (onSyncExternalChange) onSyncExternalChange()
          }
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      },
      onStartResize: (node, handle, startEvent) => {
        if (isReadOnly()) return
        const startX = startEvent.clientX
        const startY = startEvent.clientY
        const origX = node.x ?? 0
        const origY = node.y ?? 0
        const origW = typeof node.width === 'number' ? node.width : 120
        const origH = typeof node.height === 'number' ? node.height : 80
        let moved = false
        const snapshot = structuredClone(getDocument())
        let workingDoc = getDocument()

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
          workingDoc = { ...workingDoc, children: updateNodeInTree(workingDoc.children, node.id, patch) }
          onCommitDoc(workingDoc, false)
          renderCanvas()
        }
        const onUp = () => {
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
          if (moved) {
            onPushHistory(snapshot)
            onRenderInspector()
            if (onSyncExternalChange) onSyncExternalChange()
          }
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      },
      onDoubleClickText: (node, el) => {
        if (isReadOnly()) return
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
            const doc = getDocument()
            onCommitDoc({ ...doc, children: updateNodeInTree(doc.children, node.id, { content: val }) })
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

  const focusNode = (nodeId: string) => {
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

  const fitToScreen = () => {
    const doc = getDocument()
    if (!doc.children.length) {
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
    for (const child of doc.children) {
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

  // Marquee drawing listener
  viewport.addEventListener(
    'mousedown',
    (e) => {
      const activeTool = getActiveTool()
      if (e.button !== 0 || activeTool === 'select' || activeTool === 'hand' || isSpaceHeld()) return
      e.preventDefault()
      e.stopPropagation()
      onCloseMoreMenu()

      const vRect = viewport.getBoundingClientRect()
      const hitContainer = (e.target as HTMLElement | null)?.closest(
        '.pen-type-frame, .pen-type-group'
      ) as HTMLElement | null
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

  // Pan, zoom & deselect
  viewport.addEventListener('mousedown', (e) => {
    onCloseMoreMenu()
    const activeTool = getActiveTool()
    if (e.button === 1 || activeTool === 'hand' || isSpaceHeld()) {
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
      onSelectNode(null)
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

  return {
    renderCanvas,
    applyTransform,
    focusNode,
    fitToScreen,
    getZoom: () => zoom,
    setZoom: (z: number) => {
      zoom = z
      applyTransform()
    },
    getPan: () => ({ x: panX, y: panY }),
    setPan: (x: number, y: number) => {
      panX = x
      panY = y
      applyTransform()
    },
    resetZoom: () => {
      zoom = 1
      applyTransform()
    }
  }
}
