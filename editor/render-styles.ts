import {
  resolveVariable,
  type EffectObject,
  type FillObject,
  type PenNode,
  type ThemeMap,
  type VariableDef
} from './pen-model'

export function cssColor(val: unknown, vars: Record<string, VariableDef> | undefined, theme: ThemeMap): string | null {
  const resolved = resolveVariable(val, vars, theme)
  if (typeof resolved === 'string' && resolved.trim()) {
    return resolved
  }
  return null
}

export function cssNumber(val: unknown, vars: Record<string, VariableDef> | undefined, theme: ThemeMap): number | null {
  const resolved = resolveVariable(val, vars, theme)
  if (typeof resolved === 'number' && Number.isFinite(resolved)) return resolved
  return null
}

export function resolvePadding(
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

export function resolveCornerRadius(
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

export function fillToCssBackground(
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

export function applyFills(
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

export function applyStroke(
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

export function applyEffects(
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

export function applySizeAndPosition(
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


export function attachSelectionHandles(
  el: HTMLElement,
  node: PenNode,
  rawNode: PenNode,
  onStartResize: (node: PenNode, handle: string, e: MouseEvent) => void
) {
  for (const handle of ['nw', 'ne', 'sw', 'se']) {
    const h = document.createElement('div')
    h.className = `pen-resize-handle handle-${handle}`
    h.addEventListener('mousedown', (e) => {
      e.stopPropagation()
      onStartResize(rawNode, handle, e)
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
