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

function cssColor(val: unknown, vars: Record<string, VariableDef> | undefined, theme: ThemeMap): string | null {
  const resolved = resolveVariable(val, vars, theme)
  if (typeof resolved === 'string' && resolved.trim()) {
    return resolved
  }
  return null
}

function cssNumber(val: unknown, vars: Record<string, VariableDef> | undefined, theme: ThemeMap): number | null {
  const resolved = resolveVariable(val, vars, theme)
  if (typeof resolved === 'number' && Number.isFinite(resolved)) return resolved
  return null
}

function resolvePadding(
  pad: PenNode['padding'],
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): string | null {
  if (pad === undefined) return null
  if (Array.isArray(pad)) {
    const nums = pad.map((p) => cssNumber(p, vars, theme) ?? 0)
    return nums.map((n) => `${n}px`).join(' ')
  }
  const n = cssNumber(pad, vars, theme)
  return n !== null ? `${n}px` : null
}

function resolveCornerRadius(
  cr: PenNode['cornerRadius'],
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): string | null {
  if (cr === undefined) return null
  if (Array.isArray(cr)) {
    return cr.map((v) => `${cssNumber(v, vars, theme) ?? 0}px`).join(' ')
  }
  const n = cssNumber(cr, vars, theme)
  return n !== null ? `${n}px` : null
}

export function extractPrimaryFillColor(
  fill: PenNode['fill'],
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): string | null {
  if (!fill) return null
  const list = Array.isArray(fill) ? fill : [fill]
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i]
    if (typeof item === 'string') {
      return cssColor(item, vars, theme)
    }
    if (item && typeof item === 'object' && item.enabled !== false) {
      if (item.type === 'color') {
        return cssColor(item.color, vars, theme)
      }
      if (item.type === 'gradient' && item.colors?.length) {
        return cssColor(item.colors[0].color, vars, theme)
      }
    }
  }
  return null
}

function fillToCssBackground(
  fill: FillObject,
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): string | null {
  if (typeof fill === 'string') {
    return cssColor(fill, vars, theme)
  }
  if (!fill || typeof fill !== 'object' || fill.enabled === false) return null
  if (fill.type === 'color') {
    return cssColor(fill.color, vars, theme)
  }
  if (fill.type === 'gradient' && fill.colors?.length) {
    const stops = fill.colors
      .map((s) => {
        const col = cssColor(s.color, vars, theme) ?? '#000'
        const pos = cssNumber(s.position, vars, theme) ?? 0
        return `${col} ${Math.round(pos * 100)}%`
      })
      .join(', ')
    if (fill.gradientType === 'radial') {
      return `radial-gradient(circle, ${stops})`
    }
    if (fill.gradientType === 'angular') {
      return `conic-gradient(${stops})`
    }
    const rot = cssNumber(fill.rotation, vars, theme) ?? 180
    return `linear-gradient(${rot}deg, ${stops})`
  }
  if (fill.type === 'image' && fill.url) {
    const size = fill.mode === 'contain' ? 'contain' : fill.mode === 'stretch' ? '100% 100%' : 'cover'
    return `url("${fill.url}") center / ${size} no-repeat`
  }
  if (fill.type === 'mesh_gradient' && Array.isArray(fill.colors) && fill.colors.length >= 2) {
    const c0 = cssColor(fill.colors[0], vars, theme) ?? '#6366f1'
    const c1 = cssColor(fill.colors[fill.colors.length - 1], vars, theme) ?? '#ec4899'
    return `linear-gradient(135deg, ${c0}, ${c1})`
  }
  return null
}

function applyFills(
  el: HTMLElement,
  fill: PenNode['fill'],
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): void {
  if (!fill) return
  const list = Array.isArray(fill) ? fill : [fill]
  const layers: string[] = []
  let solidFallback: string | null = null

  for (const f of list) {
    const css = fillToCssBackground(f, vars, theme)
    if (!css) continue
    if (css.startsWith('linear-gradient') || css.startsWith('radial-gradient') || css.startsWith('conic-gradient') || css.startsWith('url(')) {
      layers.unshift(css)
    } else {
      solidFallback = css
    }
  }

  if (layers.length > 0) {
    el.style.background = layers.join(', ')
    if (solidFallback) el.style.backgroundColor = solidFallback
  } else if (solidFallback) {
    el.style.backgroundColor = solidFallback
  }
}

function applyStroke(
  el: HTMLElement,
  node: PenNode,
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): void {
  const strokeColor = extractPrimaryFillColor(node.stroke, vars, theme)
  if (!strokeColor) return
  const style = node.strokeDash?.length ? 'dashed' : 'solid'
  const sw = node.strokeWidth
  if (sw && typeof sw === 'object') {
    const t = cssNumber(sw.top, vars, theme) ?? 0
    const r = cssNumber(sw.right, vars, theme) ?? 0
    const b = cssNumber(sw.bottom, vars, theme) ?? 0
    const l = cssNumber(sw.left, vars, theme) ?? 0
    el.style.borderStyle = style
    el.style.borderColor = strokeColor
    el.style.borderWidth = `${t}px ${r}px ${b}px ${l}px`
  } else {
    const w = cssNumber(sw ?? 1, vars, theme) ?? 1
    el.style.border = `${w}px ${style} ${strokeColor}`
  }
}

function applyEffects(
  el: HTMLElement,
  effect: PenNode['effect'],
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): void {
  if (!effect) return
  const list = Array.isArray(effect) ? effect : [effect]
  const shadows: string[] = []
  for (const eff of list as EffectObject[]) {
    if (!eff || eff.enabled === false) continue
    if (eff.type === 'shadow') {
      const ox = cssNumber(eff.offset?.x ?? 0, vars, theme) ?? 0
      const oy = cssNumber(eff.offset?.y ?? 4, vars, theme) ?? 4
      const blur = cssNumber(eff.blur ?? 12, vars, theme) ?? 12
      const col = cssColor(eff.color ?? 'rgba(0,0,0,0.2)', vars, theme) ?? 'rgba(0,0,0,0.2)'
      const inset = eff.shadowType === 'inner' ? 'inset ' : ''
      shadows.push(`${inset}${ox}px ${oy}px ${blur}px ${col}`)
    } else if (eff.type === 'blur') {
      const r = cssNumber(eff.radius ?? 4, vars, theme) ?? 4
      el.style.filter = `blur(${r}px)`
    } else if (eff.type === 'background_blur') {
      const r = cssNumber(eff.radius ?? 8, vars, theme) ?? 8
      el.style.backdropFilter = `blur(${r}px)`
    }
  }
  if (shadows.length > 0) {
    el.style.boxShadow = shadows.join(', ')
  }
}

function applySizeAndPosition(
  el: HTMLElement,
  node: PenNode,
  inFlexParent: boolean,
  parentDir: 'horizontal' | 'vertical',
  vars: Record<string, VariableDef> | undefined,
  theme: ThemeMap
): void {
  const isAbsolute = !inFlexParent || node.layoutPosition === 'absolute'
  if (isAbsolute) {
    el.style.position = 'absolute'
    el.style.left = `${node.x ?? 0}px`
    el.style.top = `${node.y ?? 0}px`
  } else {
    el.style.position = 'relative'
  }

  const applyDim = (dim: unknown, axis: 'w' | 'h') => {
    const resolved = resolveVariable(dim, vars, theme)
    if (typeof resolved === 'number') {
      if (axis === 'w') {
        el.style.width = `${resolved}px`
        el.style.flexShrink = '0'
      } else {
        el.style.height = `${resolved}px`
        el.style.flexShrink = '0'
      }
      return
    }
    if (typeof resolved === 'string') {
      if (resolved.startsWith('fill_container')) {
        if (inFlexParent && ((axis === 'w' && parentDir === 'horizontal') || (axis === 'h' && parentDir === 'vertical'))) {
          el.style.flex = '1 1 0%'
          if (axis === 'w') el.style.minWidth = '0'
          else el.style.minHeight = '0'
        } else {
          if (axis === 'w') el.style.width = '100%'
          else el.style.height = '100%'
        }
      } else if (resolved.startsWith('fit_content')) {
        if (axis === 'w') el.style.width = 'fit-content'
        else el.style.height = 'fit-content'
      }
    }
  }

  applyDim(node.width, 'w')
  applyDim(node.height, 'h')
}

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
    for (const handle of ['nw', 'ne', 'sw', 'se']) {
      const h = document.createElement('div')
      h.className = `pen-resize-handle handle-${handle}`
      h.addEventListener('mousedown', (e) => {
        e.stopPropagation()
        callbacks.onStartResize(rawNode, handle, e)
      })
      el.appendChild(h)
    }
    const dimBadge = document.createElement('div')
    dimBadge.className = 'pen-dim-badge'
    const dw = typeof node.width === 'number' ? Math.round(node.width) : node.width ?? 'auto'
    const dh = typeof node.height === 'number' ? Math.round(node.height) : node.height ?? 'auto'
    dimBadge.textContent = `${dw} × ${dh}`
    el.appendChild(dimBadge)
  }

  el.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return
    e.stopPropagation()
    callbacks.onSelect(rawNode.id)
    callbacks.onStartDrag(rawNode, e)
  })

  return el
}

const LUCIDE_ICONS: Record<string, string> = {
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  'arrow-down': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'chevrons-up-down': '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
  'more-horizontal': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  'more-vertical': '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
  'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
  'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  'help-circle': '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/>',
  'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>'
}

function getLucideSvg(name: string): string | null {
  const key = name.trim().toLowerCase()
  const body = LUCIDE_ICONS[key]
  if (!body) return null
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}

function getWrappedLines(el: HTMLElement): Array<{ text: string; top: number; left: number }> {
  const textNode = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE)
  if (!textNode || !textNode.textContent) return []
  const content = textNode.textContent
  const range = document.createRange()
  const lines: Array<{ text: string; top: number; left: number }> = []
  let lineStart = 0
  let currentTop: number | null = null
  let currentLeft = 0

  for (let i = 0; i < content.length; i++) {
    if (content[i] === '\n') {
      lines.push({ text: content.slice(lineStart, i), top: currentTop ?? el.getBoundingClientRect().top, left: currentLeft || el.getBoundingClientRect().left })
      lineStart = i + 1
      currentTop = null
      continue
    }
    range.setStart(textNode, i)
    range.setEnd(textNode, i + 1)
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) continue
    if (currentTop === null) {
      currentTop = rect.top
      currentLeft = rect.left
    } else if (Math.abs(rect.top - currentTop) > rect.height * 0.5) {
      lines.push({ text: content.slice(lineStart, i).trimEnd(), top: currentTop, left: currentLeft })
      lineStart = i
      while (lineStart < content.length && content[lineStart] === ' ') lineStart++
      currentTop = rect.top
      currentLeft = rect.left
    }
  }
  if (lineStart <= content.length) {
    const tail = content.slice(lineStart)
    if (tail.length > 0 && currentTop !== null) {
      lines.push({ text: tail, top: currentTop, left: currentLeft })
    }
  }
  return lines
}

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function isTransparent(color: string): boolean {
  return !color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)'
}

/** Export the live laid-out `#stage` DOM to an accurate 1:1 SVG string. */
export function exportStageToSvg(stageEl: HTMLElement, zoom: number): string {
  const roots = Array.from(stageEl.children).filter((c): c is HTMLElement => c.classList.contains('pen-node'))
  if (roots.length === 0) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"></svg>\n'
  }

  const stageRect = stageEl.getBoundingClientRect()
  const scale = zoom > 0 ? zoom : 1

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const r of roots) {
    const br = r.getBoundingClientRect()
    const x = (br.left - stageRect.left) / scale
    const y = (br.top - stageRect.top) / scale
    const w = br.width / scale
    const h = br.height / scale
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + w)
    maxY = Math.max(maxY, y + h)
  }

  const totalW = Math.max(1, Math.round(maxX - minX))
  const totalH = Math.max(1, Math.round(maxY - minY))
  const out: string[] = []

  const walkDom = (el: HTMLElement) => {
    const br = el.getBoundingClientRect()
    const x = +((br.left - stageRect.left) / scale - minX).toFixed(2)
    const y = +((br.top - stageRect.top) / scale - minY).toFixed(2)
    const w = +(br.width / scale).toFixed(2)
    const h = +(br.height / scale).toFixed(2)
    const cs = getComputedStyle(el)
    const opacity = parseFloat(cs.opacity)
    const opAttr = Number.isFinite(opacity) && opacity < 1 ? ` opacity="${opacity}"` : ''

    if (el.classList.contains('pen-type-ellipse') && !el.querySelector('svg')) {
      const fill = isTransparent(cs.backgroundColor) ? 'none' : cs.backgroundColor
      const bw = parseFloat(cs.borderTopWidth) || 0
      const stroke = bw > 0 && !isTransparent(cs.borderTopColor) ? cs.borderTopColor : 'none'
      out.push(
        `<ellipse cx="${+(x + w / 2).toFixed(2)}" cy="${+(y + h / 2).toFixed(2)}" rx="${+(w / 2).toFixed(2)}" ry="${+(h / 2).toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="${bw}"${opAttr}/>`
      )
    } else if (
      (el.classList.contains('pen-type-icon') ||
        el.classList.contains('pen-type-polygon') ||
        el.classList.contains('pen-type-path') ||
        el.classList.contains('pen-type-ellipse')) &&
      el.querySelector(':scope > svg')
    ) {
      const svg = el.querySelector(':scope > svg')!
      const vb = svg.getAttribute('viewBox') ?? '0 0 24 24'
      const inner = svg.innerHTML.replace(/currentColor/g, cs.color || '#000000')
      const strokeAttr = svg.getAttribute('stroke')
        ? ` stroke="${svg.getAttribute('stroke') === 'currentColor' ? cs.color : svg.getAttribute('stroke')}"`
        : ''
      const fillAttr = svg.getAttribute('fill') ? ` fill="${svg.getAttribute('fill')}"` : ''
      const swAttr = svg.getAttribute('stroke-width') ? ` stroke-width="${svg.getAttribute('stroke-width')}"` : ''
      const slcAttr = svg.getAttribute('stroke-linecap') ? ` stroke-linecap="${svg.getAttribute('stroke-linecap')}"` : ''
      const sljAttr = svg.getAttribute('stroke-linejoin') ? ` stroke-linejoin="${svg.getAttribute('stroke-linejoin')}"` : ''
      out.push(
        `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}"${fillAttr}${strokeAttr}${swAttr}${slcAttr}${sljAttr}${opAttr}>${inner}</svg>`
      )
    } else if (el.classList.contains('pen-type-text') || el.classList.contains('pen-type-note')) {
      if (el.classList.contains('pen-type-note') && !isTransparent(cs.backgroundColor)) {
        const rx = parseFloat(cs.borderTopLeftRadius) || 0
        out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${cs.backgroundColor}"${opAttr}/>`)
      }
      const fs = parseFloat(cs.fontSize) || 14
      const ff = escapeXml(cs.fontFamily || 'Inter, sans-serif')
      const fw = cs.fontWeight || '400'
      const fill = cs.color || '#000000'
      const wrapped = getWrappedLines(el)
      if (wrapped.length > 0) {
        for (const line of wrapped) {
          const lx = +((line.left - stageRect.left) / scale - minX).toFixed(2)
          const ly = +((line.top - stageRect.top) / scale - minY + fs * 0.85).toFixed(2)
          out.push(
            `<text x="${lx}" y="${ly}" font-family="${ff}" font-size="${fs}" font-weight="${fw}" fill="${fill}" text-anchor="start"${opAttr}>${escapeXml(line.text)}</text>`
          )
        }
      } else {
        const text = el.textContent ?? ''
        const lines = text.split('\n')
        const padLeft = el.classList.contains('pen-type-note') ? 12 : 0
        const padTop = el.classList.contains('pen-type-note') ? 12 : 0
        const lineStep = fs * 1.3
        const anchor = cs.textAlign === 'center' ? 'middle' : cs.textAlign === 'right' ? 'end' : 'start'
        const tx = cs.textAlign === 'center' ? x + w / 2 : cs.textAlign === 'right' ? x + w : x + padLeft
        for (let i = 0; i < lines.length; i++) {
          const ty = +(y + padTop + fs * 0.85 + i * lineStep).toFixed(2)
          out.push(
            `<text x="${+tx.toFixed(2)}" y="${ty}" font-family="${ff}" font-size="${fs}" font-weight="${fw}" fill="${fill}" text-anchor="${anchor}"${opAttr}>${escapeXml(lines[i])}</text>`
          )
        }
      }
    } else {
      const fill = isTransparent(cs.backgroundColor) ? 'none' : cs.backgroundColor
      const bw = parseFloat(cs.borderTopWidth) || 0
      const stroke = bw > 0 && !isTransparent(cs.borderTopColor) ? cs.borderTopColor : 'none'
      const rx = parseFloat(cs.borderTopLeftRadius) || 0
      if (fill !== 'none' || stroke !== 'none') {
        out.push(
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${bw}"${opAttr}/>`
        )
      }
    }

    for (const child of Array.from(el.children)) {
      if (child instanceof HTMLElement && child.classList.contains('pen-node')) {
        walkDom(child)
      }
    }
  }

  for (const root of roots) {
    walkDom(root)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">\n${out.join('\n')}\n</svg>\n`
}

/** Build a standalone SVG snapshot of the top-level `.pen` document for export. */
export function exportDocumentToSvg(doc: PenDocument, theme: ThemeMap): string {
  let maxX = 800
  let maxY = 600
  for (const child of doc.children) {
    const x = child.x ?? 0
    const y = child.y ?? 0
    const w = typeof child.width === 'number' ? child.width : 300
    const h = typeof child.height === 'number' ? child.height : 200
    maxX = Math.max(maxX, x + w + 80)
    maxY = Math.max(maxY, y + h + 80)
  }

  const rects: string[] = []
  const walk = (nodes: PenNode[], ox: number, oy: number) => {
    for (const n of nodes) {
      if (n.enabled === false) continue
      const x = ox + (n.x ?? 0)
      const y = oy + (n.y ?? 0)
      const w = typeof n.width === 'number' ? n.width : 120
      const h = typeof n.height === 'number' ? n.height : 60
      const fill = extractPrimaryFillColor(n.fill, doc.variables, theme) ?? 'none'
      const stroke = extractPrimaryFillColor(n.stroke, doc.variables, theme) ?? 'none'
      const sw = typeof n.strokeWidth === 'number' ? n.strokeWidth : 1
      if (n.type === 'ellipse') {
        rects.push(`<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`)
      } else if (n.type === 'text') {
        const fs = typeof n.fontSize === 'number' ? n.fontSize : 14
        const content = String(n.content ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        rects.push(`<text x="${x}" y="${y + fs}" font-size="${fs}" fill="${fill === 'none' ? '#111' : fill}">${content}</text>`)
      } else {
        const rx = typeof n.cornerRadius === 'number' ? n.cornerRadius : 0
        rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`)
      }
      if (n.children?.length) walk(n.children, x, y)
    }
  }
  walk(doc.children, 0, 0)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}">\n${rects.join('\n')}\n</svg>\n`
}
