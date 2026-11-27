export type ThemeMap = Record<string, string>

export interface VariableEntry {
  value: string | number | boolean
  theme?: ThemeMap
}

export interface VariableDef {
  type: 'color' | 'number' | 'string' | 'boolean'
  value: string | number | boolean | VariableEntry[]
}

export interface GradientStop {
  color: string
  position: number | string
}

export type FillObject =
  | string
  | {
      type: 'color'
      enabled?: boolean | string
      color: string
      blendMode?: string
    }
  | {
      type: 'gradient'
      enabled?: boolean | string
      gradientType?: 'linear' | 'radial' | 'angular'
      opacity?: number | string
      rotation?: number | string
      center?: { x?: number; y?: number }
      size?: { width?: number | string; height?: number | string }
      colors?: GradientStop[]
    }
  | {
      type: 'image'
      enabled?: boolean | string
      opacity?: number | string
      url?: string
      mode?: 'cover' | 'contain' | 'stretch'
    }
  | {
      type: 'mesh_gradient' | 'shader'
      enabled?: boolean | string
      colors?: string[]
      [key: string]: unknown
    }

export type EffectObject =
  | {
      type: 'shadow'
      enabled?: boolean | string
      shadowType?: 'inner' | 'outer'
      offset?: { x?: number | string; y?: number | string }
      blur?: number | string
      color?: string
    }
  | {
      type: 'blur' | 'background_blur'
      enabled?: boolean | string
      radius?: number | string
    }
  | {
      type: 'shader'
      enabled?: boolean | string
      [key: string]: unknown
    }

export interface PenNode {
  id: string
  type:
    | 'frame'
    | 'variants'
    | 'group'
    | 'rectangle'
    | 'ellipse'
    | 'polygon'
    | 'path'
    | 'text'
    | 'note'
    | 'icon'
    | 'script'
    | 'browser'
    | 'ref'
  name?: string
  x?: number
  y?: number
  width?: number | string
  height?: number | string
  rotation?: number | string
  opacity?: number | string
  enabled?: boolean | string
  flipX?: boolean | string
  flipY?: boolean | string
  layoutPosition?: 'auto' | 'absolute'
  reusable?: boolean | Record<string, string | string[]>
  theme?: ThemeMap

  // Layout (frame / variants)
  layout?: 'none' | 'vertical' | 'horizontal'
  gap?: number | string
  padding?: number | string | [number | string, number | string] | [number | string, number | string, number | string, number | string]
  justifyContent?: 'start' | 'center' | 'end' | 'space_between' | 'space_around'
  alignItems?: 'start' | 'center' | 'end'
  clip?: boolean | string
  placeholder?: boolean

  // Appearance
  fill?: FillObject | FillObject[]
  stroke?: FillObject | FillObject[]
  strokeWidth?: number | string | { top?: number | string; right?: number | string; bottom?: number | string; left?: number | string }
  strokeDash?: number[]
  strokeAlignment?: 'inner' | 'center' | 'outer'
  cornerRadius?: number | string | [number | string, number | string, number | string, number | string]
  effect?: EffectObject | EffectObject[]

  // Text
  content?: string
  fontFamily?: string
  fontSize?: number | string
  fontWeight?: string
  fontStyle?: string
  letterSpacing?: number | string
  lineHeight?: number | string
  textAlign?: 'left' | 'center' | 'right' | 'justify'
  textAlignVertical?: 'top' | 'middle' | 'bottom'
  textGrowth?: 'auto' | 'fixed-width' | 'fixed-width-height'
  underline?: boolean | string
  strikethrough?: boolean | string

  // Shape specifics
  innerRadius?: number | string
  startAngle?: number | string
  sweepAngle?: number | string
  polygonCount?: number | string
  geometry?: string
  fillRule?: 'nonzero' | 'evenodd'
  viewBox?: [number, number, number, number]

  // Note / Icon / Browser
  color?: string
  library?: string
  icon?: string
  weight?: number | string
  url?: string

  // Ref
  ref?: string
  variant?: Record<string, string>
  descendants?: Record<string, Partial<PenNode>>

  children?: PenNode[]
  [key: string]: unknown
}

export interface PenDocument {
  version: string
  themes?: Record<string, string[]>
  imports?: Record<string, string>
  variables?: Record<string, VariableDef>
  children: PenNode[]
  fileToken?: string
  [key: string]: unknown
}

export function createEmptyPenDocument(): PenDocument {
  return {
    version: '2.25',
    children: []
  }
}

export function parsePenDocument(text: string): { ok: true; doc: PenDocument } | { ok: false; error: string } {
  const trimmed = text.trim()
  if (!trimmed) {
    return { ok: true, doc: createEmptyPenDocument() }
  }
  try {
    const raw = JSON.parse(trimmed) as unknown
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'Root value must be a JSON object' }
    }
    const obj = raw as Record<string, unknown>
    const doc: PenDocument = {
      ...obj,
      version: typeof obj.version === 'string' ? obj.version : '2.25',
      ...(obj.themes && typeof obj.themes === 'object' ? { themes: obj.themes as Record<string, string[]> } : {}),
      ...(obj.imports && typeof obj.imports === 'object' ? { imports: obj.imports as Record<string, string> } : {}),
      ...(obj.variables && typeof obj.variables === 'object' ? { variables: obj.variables as Record<string, VariableDef> } : {}),
      children: Array.isArray(obj.children) ? (obj.children as PenNode[]) : []
    }
    return { ok: true, doc }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' }
  }
}

export function serializePenDocument(doc: PenDocument): string {
  return `${JSON.stringify(doc, null, 2)}\n`
}

export function genId(prefix = 'node'): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return `${prefix}-${out}`
}

export function resolveVariable<T>(
  value: T,
  variables: Record<string, VariableDef> | undefined,
  activeTheme: ThemeMap
): T {
  if (typeof value !== 'string' || !value.startsWith('$') || !variables) {
    return value
  }
  const key = value.slice(1)
  const def = variables[key]
  if (!def) {
    return value
  }
  if (!Array.isArray(def.value)) {
    return def.value as unknown as T
  }
  // Pick first entry whose theme matches activeTheme, else first entry
  for (const entry of def.value) {
    if (!entry.theme) continue
    const matches = Object.entries(entry.theme).every(([axis, val]) => activeTheme[axis] === val)
    if (matches) {
      return entry.value as unknown as T
    }
  }
  return (def.value[0]?.value ?? value) as unknown as T
}

export function findNodeById(nodes: PenNode[], id: string): PenNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    if (node.children) {
      const found = findNodeById(node.children, id)
      if (found) return found
    }
  }
  return null
}

export function findParentOf(
  nodes: PenNode[],
  id: string,
  parent: PenNode | null = null
): { parent: PenNode | null; index: number } | null {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    if (node.id === id) return { parent, index: i }
    if (node.children) {
      const found = findParentOf(node.children, id, node)
      if (found) return found
    }
  }
  return null
}

export function cloneNodeWithNewIds(node: PenNode): PenNode {
  const copy: PenNode = { ...node, id: genId(node.type) }
  if (node.children) {
    copy.children = node.children.map(cloneNodeWithNewIds)
  }
  return copy
}

export function updateNodeInTree(nodes: PenNode[], id: string, patch: Partial<PenNode>): PenNode[] {
  return nodes.map((node) => {
    if (node.id === id) {
      return { ...node, ...patch }
    }
    if (node.children) {
      return { ...node, children: updateNodeInTree(node.children, id, patch) }
    }
    return node
  })
}

export function deleteNodeInTree(nodes: PenNode[], id: string): PenNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => (node.children ? { ...node, children: deleteNodeInTree(node.children, id) } : node))
}

export function insertNodeInTree(nodes: PenNode[], parentId: string | null, newNode: PenNode): PenNode[] {
  if (!parentId) {
    return [...nodes, newNode]
  }
  return nodes.map((node) => {
    if (node.id === parentId) {
      return { ...node, children: [...(node.children ?? []), newNode] }
    }
    if (node.children) {
      return { ...node, children: insertNodeInTree(node.children, parentId, newNode) }
    }
    return node
  })
}

export function countNodes(nodes: PenNode[]): number {
  let count = 0
  for (const node of nodes) {
    count += 1
    if (node.children) count += countNodes(node.children)
  }
  return count
}

export function resolveRefNode(refNode: PenNode, allNodes: PenNode[]): PenNode | null {
  if (!refNode.ref) return null
  const target = findNodeById(allNodes, refNode.ref)
  if (!target) return null

  let resolved: PenNode = target
  if (target.type === 'variants' && target.children?.length) {
    const wanted = refNode.variant ?? {}
    const match =
      target.children.find((variantChild) => {
        if (variantChild.reusable === true) return true
        if (!variantChild.reusable || typeof variantChild.reusable !== 'object') return false
        return Object.entries(variantChild.reusable).every(([axis, val]) => {
          const wantedVal = wanted[axis]
          return wantedVal === undefined || wantedVal === val
        })
      }) ?? target.children[0]
    resolved = match
  }

  return applyOverrides(resolved, refNode.descendants ?? {}, '')
}

function applyOverrides(
  node: PenNode,
  descendants: Record<string, Partial<PenNode>>,
  prefix: string
): PenNode {
  const path = prefix ? `${prefix}/${node.id}` : node.id
  const override = descendants[path] ?? descendants[node.id] ?? (node.name ? descendants[node.name] : undefined)
  let next: PenNode = node
  if (override) {
    if ('type' in override && override.type) {
      next = { ...override, id: node.id } as PenNode
    } else {
      next = { ...node, ...override }
    }
  }
  if (next.children) {
    next = {
      ...next,
      children: next.children.map((child) => applyOverrides(child, descendants, path))
    }
  }
  return next
}
