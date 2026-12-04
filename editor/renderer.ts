import { getLucideSvg } from './lucide-icons'
import {
  resolveRefNode,
  resolveVariable,
  type EffectObject,
  type FillObject,
  type PenDocument,
  type PenNode,
  type ThemeMap,
  type VariableDef
} from './pen-model'

export interface RenderCallbacks {
  selectedId: string | null
  onSelect: (id: string | null) => void
  onStartDrag: (node: PenNode, e: MouseEvent) => void
  onStartResize: (node: PenNode, handle: string, e: MouseEvent) => void
  onDoubleClickText: (node: PenNode, el: HTMLElement) => void
}

import {
  applyEffects,
  applyFills,
  applySizeAndPosition,
  applyStroke,
  attachSelectionHandles,
  cssColor,
  cssNumber,
  extractPrimaryFillColor,
  resolveCornerRadius,
  resolvePadding
} from './render-styles'
export { extractPrimaryFillColor }
export function renderDocumentToCanvas(
  container: HTMLElement,
  doc: PenDocument,
  activeTheme: ThemeMap,
  callbacks: RenderCallbacks
): void {
  container.innerHTML = ''
  const vars = doc.variables

  for (const child of doc.children) {
    const el = renderNode(child, doc.children, false, 'horizontal', true, vars, activeTheme, callbacks)
    if (el) container.appendChild(el)
  }
}

function renderNode(
  rawNode: PenNode,
  allNodes: PenNode[],
  inFlexParent: boolean,
  parentDir: 'horizontal' | 'vertical',
  isRoot: boolean,
  vars: Record<string, VariableDef> | undefined,
  parentTheme: ThemeMap,
  callbacks: RenderCallbacks
): HTMLElement | null {
  const nodeTheme = rawNode.theme ? { ...parentTheme, ...rawNode.theme } : parentTheme
  const enabled = resolveVariable(rawNode.enabled, vars, nodeTheme)
  if (enabled === false) return null

  let node = rawNode
  if (rawNode.type === 'ref') {
    const resolved = resolveRefNode(rawNode, allNodes)
    if (resolved) {
      node = {
        ...resolved,
        id: rawNode.id,
        name: rawNode.name ?? resolved.name,
        x: rawNode.x ?? resolved.x,
        y: rawNode.y ?? resolved.y,
        width: rawNode.width ?? resolved.width,
        height: rawNode.height ?? resolved.height,
        layoutPosition: rawNode.layoutPosition ?? resolved.layoutPosition
      }
    }
  }

  const el = document.createElement('div')
  el.className = `pen-node pen-type-${node.type}`
  el.dataset.nodeId = rawNode.id

  applySizeAndPosition(el, node, inFlexParent, parentDir, vars, nodeTheme)

  const opacity = cssNumber(node.opacity, vars, nodeTheme)
  if (opacity !== null) el.style.opacity = String(opacity)

  const transforms: string[] = []
  const rot = cssNumber(node.rotation, vars, nodeTheme)
  if (rot) {
    el.style.transformOrigin = 'top left'
    transforms.push(`rotate(${-rot}deg)`)
  }
  if (node.flipX) transforms.push('scaleX(-1)')
  if (node.flipY) transforms.push('scaleY(-1)')
  if (transforms.length > 0) el.style.transform = transforms.join(' ')

  const isSelected = callbacks.selectedId === rawNode.id
  if (isSelected) el.classList.add('selected')

  // Frame / Variants / Group
  if (node.type === 'frame' || node.type === 'variants') {
    const layout = node.layout ?? 'horizontal'
    const isFlex = layout === 'horizontal' || layout === 'vertical'
    if (isFlex) {
      el.style.display = 'flex'
      el.style.flexDirection = layout === 'vertical' ? 'column' : 'row'
      const gap = cssNumber(node.gap ?? 0, vars, nodeTheme) ?? 0
      el.style.gap = `${gap}px`
      const pad = resolvePadding(node.padding, vars, nodeTheme)
      if (pad) el.style.padding = pad
      const jcMap: Record<string, string> = {
        start: 'flex-start',
        center: 'center',
        end: 'flex-end',
        space_between: 'space-between',
        space_around: 'space-around'
      }
      if (node.justifyContent) el.style.justifyContent = jcMap[node.justifyContent] ?? 'flex-start'
      const aiMap: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end' }
      if (node.alignItems) el.style.alignItems = aiMap[node.alignItems] ?? 'flex-start'
    }
    if (node.clip) el.style.overflow = 'hidden'
    const cr = resolveCornerRadius(node.cornerRadius, vars, nodeTheme)
    if (cr) el.style.borderRadius = cr
    applyFills(el, node.fill, vars, nodeTheme)
    applyStroke(el, node, vars, nodeTheme)
    applyEffects(el, node.effect, vars, nodeTheme)

    if (isRoot) {
      const tag = document.createElement('div')
      tag.className = 'pen-root-label'
      tag.textContent = (rawNode.reusable ? '◇ ' : '') + (rawNode.name || rawNode.type)
      el.appendChild(tag)
    }

    const dir: 'horizontal' | 'vertical' = layout === 'vertical' ? 'vertical' : 'horizontal'
    for (const child of node.children ?? []) {
      const childEl = renderNode(child, allNodes, isFlex, dir, false, vars, nodeTheme, callbacks)
      if (childEl) el.appendChild(childEl)
    }
  } else if (node.type === 'group') {
    applyEffects(el, node.effect, vars, nodeTheme)
    for (const child of node.children ?? []) {
      const childEl = renderNode(child, allNodes, false, 'horizontal', false, vars, nodeTheme, callbacks)
      if (childEl) el.appendChild(childEl)
    }
  } else if (node.type === 'rectangle') {
    if (!node.width) el.style.width = '120px'
    if (!node.height) el.style.height = '80px'
    const cr = resolveCornerRadius(node.cornerRadius, vars, nodeTheme)
    if (cr) el.style.borderRadius = cr
    applyFills(el, node.fill, vars, nodeTheme)
    applyStroke(el, node, vars, nodeTheme)
    applyEffects(el, node.effect, vars, nodeTheme)
  } else if (node.type === 'ellipse') {
    const w = cssNumber(node.width, vars, nodeTheme) ?? 100
    const h = cssNumber(node.height, vars, nodeTheme) ?? 100
    if (!node.width) el.style.width = `${w}px`
    if (!node.height) el.style.height = `${h}px`
    const inner = cssNumber(node.innerRadius ?? 0, vars, nodeTheme) ?? 0
    if (inner > 0) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 100 100')
      svg.style.width = '100%'
      svg.style.height = '100%'
      const rOuter = 48
      const rInner = 48 * Math.min(0.98, Math.max(0.05, inner))
      const strokeW = rOuter - rInner
      const rMid = (rOuter + rInner) / 2
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
      circle.setAttribute('cx', '50')
      circle.setAttribute('cy', '50')
      circle.setAttribute('r', String(rMid))
      circle.setAttribute('fill', 'none')
      circle.setAttribute('stroke', extractPrimaryFillColor(node.fill, vars, nodeTheme) ?? '#6366f1')
      circle.setAttribute('stroke-width', String(strokeW))
      svg.appendChild(circle)
      el.appendChild(svg)
    } else {
      el.style.borderRadius = '50%'
      applyFills(el, node.fill, vars, nodeTheme)
      applyStroke(el, node, vars, nodeTheme)
    }
    applyEffects(el, node.effect, vars, nodeTheme)
  } else if (node.type === 'polygon') {
    const count = Math.max(3, cssNumber(node.polygonCount ?? 6, vars, nodeTheme) ?? 6)
    if (!node.width) el.style.width = '100px'
    if (!node.height) el.style.height = '100px'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 100 100')
    svg.style.width = '100%'
    svg.style.height = '100%'
    const pts: string[] = []
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count - Math.PI / 2
      pts.push(`${50 + 46 * Math.cos(a)},${50 + 46 * Math.sin(a)}`)
    }
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
    poly.setAttribute('points', pts.join(' '))
    poly.setAttribute('fill', extractPrimaryFillColor(node.fill, vars, nodeTheme) ?? '#6366f1')
    const sc = extractPrimaryFillColor(node.stroke, vars, nodeTheme)
    if (sc) {
      poly.setAttribute('stroke', sc)
      poly.setAttribute('stroke-width', String(cssNumber(node.strokeWidth ?? 2, vars, nodeTheme) ?? 2))
    }
    svg.appendChild(poly)
    el.appendChild(svg)
  } else if (node.type === 'path') {
    if (!node.width) el.style.width = '48px'
    if (!node.height) el.style.height = '48px'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const vb = node.viewBox ? node.viewBox.join(' ') : '0 0 24 24'
    svg.setAttribute('viewBox', vb)
    svg.style.width = '100%'
    svg.style.height = '100%'
    const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    pathEl.setAttribute('d', node.geometry ?? '')
    if (node.fillRule) pathEl.setAttribute('fill-rule', node.fillRule)
    pathEl.setAttribute('fill', extractPrimaryFillColor(node.fill, vars, nodeTheme) ?? 'none')
    const sc = extractPrimaryFillColor(node.stroke, vars, nodeTheme)
    if (sc) {
      pathEl.setAttribute('stroke', sc)
      pathEl.setAttribute('stroke-width', String(cssNumber(node.strokeWidth ?? 1.5, vars, nodeTheme) ?? 1.5))
    }
    svg.appendChild(pathEl)
    el.appendChild(svg)
  } else if (node.type === 'text') {
    const textContent = resolveVariable(node.content ?? '', vars, nodeTheme)
    el.textContent = typeof textContent === 'string' ? textContent : String(textContent ?? '')
    const color = extractPrimaryFillColor(node.fill, vars, nodeTheme)
    if (color) el.style.color = color
    const ff = resolveVariable(node.fontFamily, vars, nodeTheme)
    if (typeof ff === 'string') el.style.fontFamily = `${ff}, system-ui, sans-serif`
    const fs = cssNumber(node.fontSize ?? 14, vars, nodeTheme)
    if (fs !== null) el.style.fontSize = `${fs}px`
    const fw = resolveVariable(node.fontWeight, vars, nodeTheme)
    if (fw) el.style.fontWeight = String(fw)
    if (node.fontStyle) el.style.fontStyle = String(node.fontStyle)
    const ls = cssNumber(node.letterSpacing, vars, nodeTheme)
    if (ls !== null) el.style.letterSpacing = `${ls}px`
    const lh = cssNumber(node.lineHeight, vars, nodeTheme)
    if (lh !== null) el.style.lineHeight = String(lh)
    if (node.textAlign) el.style.textAlign = node.textAlign
    const deco: string[] = []
    if (node.underline) deco.push('underline')
    if (node.strikethrough) deco.push('line-through')
    if (deco.length) el.style.textDecoration = deco.join(' ')

    const growth = node.textGrowth ?? 'auto'
    if (growth === 'auto') {
      el.style.whiteSpace = 'pre'
      el.style.width = 'fit-content'
      el.style.height = 'fit-content'
    } else {
      el.style.whiteSpace = 'pre-wrap'
      el.style.wordBreak = 'break-word'
      if (growth === 'fixed-width-height' && node.textAlignVertical) {
        el.style.display = 'flex'
        el.style.flexDirection = 'column'
        el.style.justifyContent =
          node.textAlignVertical === 'middle' ? 'center' : node.textAlignVertical === 'bottom' ? 'flex-end' : 'flex-start'
      }
    }
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation()
      callbacks.onDoubleClickText(rawNode, el)
    })
  } else if (node.type === 'note') {
    if (!node.width) el.style.width = '200px'
    if (!node.height) el.style.height = '160px'
    el.style.backgroundColor = cssColor(node.color ?? '#FEE484', vars, nodeTheme) ?? '#FEE484'
    el.style.color = '#1f2937'
    el.style.padding = '12px'
    el.style.borderRadius = '6px'
    el.style.fontSize = '13px'
    el.style.lineHeight = '1.4'
    el.style.whiteSpace = 'pre-wrap'
    el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.18)'
    el.textContent = String(resolveVariable(node.content ?? '', vars, nodeTheme) ?? '')
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation()
      callbacks.onDoubleClickText(rawNode, el)
    })
  } else if (node.type === 'icon') {
    const w = cssNumber(node.width, vars, nodeTheme) ?? 20
    const h = cssNumber(node.height, vars, nodeTheme) ?? 20
    if (!node.width) el.style.width = `${w}px`
    if (!node.height) el.style.height = `${h}px`
    el.style.display = 'flex'
    el.style.alignItems = 'center'
    el.style.justifyContent = 'center'
    el.style.flexShrink = '0'
    const iconColor = extractPrimaryFillColor(node.fill, vars, nodeTheme) ?? '#94a3b8'
    el.style.color = iconColor
    el.title = `${node.library ?? 'lucide'}: ${node.icon ?? ''}`
    const svgMarkup = getLucideSvg(node.icon ?? '')
    if (svgMarkup) {
      el.innerHTML = svgMarkup
      const svgEl = el.querySelector('svg')
      if (svgEl) {
        svgEl.style.width = '100%'
        svgEl.style.height = '100%'
        svgEl.style.display = 'block'
      }
    } else {
      el.style.border = '1px dashed rgba(148,163,184,0.35)'
      el.style.borderRadius = '4px'
      el.style.fontSize = '10px'
      el.textContent = (node.icon ?? '★').slice(0, 3)
    }
  } else if (node.type === 'browser') {
    if (!node.width) el.style.width = '480px'
    if (!node.height) el.style.height = '320px'
    el.style.background = '#1e293b'
    el.style.border = '1px solid #334155'
    el.style.borderRadius = '8px'
    el.style.display = 'flex'
    el.style.flexDirection = 'column'
    el.style.overflow = 'hidden'
    const bar = document.createElement('div')
    bar.style.cssText = 'padding:6px 10px;background:#0f172a;color:#94a3b8;font-size:11px;border-bottom:1px solid #334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'
    bar.textContent = `🌐 ${node.url || 'Browser Node'}`
    const body = document.createElement('div')
    body.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;'
    body.textContent = node.url || 'No URL'
    el.append(bar, body)
  } else if (node.type === 'ref') {
    if (!node.width) el.style.width = '140px'
    if (!node.height) el.style.height = '44px'
    el.style.border = '1px dashed #a855f7'
    el.style.borderRadius = '6px'
    el.style.display = 'flex'
    el.style.alignItems = 'center'
    el.style.justifyContent = 'center'
    el.style.color = '#c084fc'
    el.style.fontSize = '11px'
    el.textContent = `↗ ref:${node.ref ?? '?'}`
  }

  // Selection handles + live W × H pill
  if (isSelected) {
    attachSelectionHandles(el, node, rawNode, callbacks.onStartResize)
  }

  el.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return
    e.stopPropagation()
    callbacks.onSelect(rawNode.id)
    callbacks.onStartDrag(rawNode, e)
  })

  return el
}


export { exportStageToSvg, exportDocumentToSvg } from './svg-export'
