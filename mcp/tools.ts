import { readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import {
  parsePenDocument,
  serializePenDocument,
  findNodeById,
  findParentOf,
  updateNodeInTree,
  deleteNodeInTree,
  insertNodeInTree,
  buildDocumentOutline,
  genId,
  type PenDocument,
  type PenNode
} from '../editor/pen-model.ts'

export async function resolveTargetFile(filePath?: string, cwd: string = process.cwd()): Promise<string> {
  if (filePath) {
    return resolve(cwd, filePath)
  }
  const defaultPath = join(cwd, 'design.pen')
  try {
    await readFile(defaultPath)
    return defaultPath
  } catch {}

  // Find first .pen file in current directory
  try {
    const entries = await readdir(cwd)
    const penFile = entries.find((f) => f.endsWith('.pen'))
    if (penFile) return join(cwd, penFile)
  } catch {}

  throw new Error('No .pen design file found in current directory. Please provide filePath.')
}

export async function loadDocument(filePath: string): Promise<PenDocument> {
  const content = await readFile(filePath, 'utf8')
  const parsed = parsePenDocument(content)
  if (!parsed.ok) {
    throw new Error(`Failed to parse ${filePath}: invalid .pen JSON`)
  }
  return parsed.doc
}

export async function saveDocument(filePath: string, doc: PenDocument): Promise<void> {
  const serialized = serializePenDocument(doc)
  await writeFile(filePath, serialized, 'utf8')
}

export interface NodeSearchResult {
  id: string
  name?: string
  type: string
  parentId: string | null
  content?: string
  width?: number | string
  height?: number | string
}

export function searchNodesInDoc(
  doc: PenDocument,
  filter: { namePattern?: string; type?: string; textContent?: string }
): NodeSearchResult[] {
  const results: NodeSearchResult[] = []
  const nameRe = filter.namePattern ? new RegExp(filter.namePattern, 'i') : null
  const textSub = filter.textContent ? filter.textContent.toLowerCase() : null

  function visit(node: PenNode, parentId: string | null) {
    let match = true
    if (filter.type && node.type !== filter.type) {
      match = false
    }
    if (nameRe && (!node.name || !nameRe.test(node.name))) {
      match = false
    }
    if (textSub && (!node.content || !node.content.toLowerCase().includes(textSub))) {
      match = false
    }

    if (match) {
      results.push({
        id: node.id,
        name: node.name,
        type: node.type,
        parentId,
        content: node.content,
        width: node.width,
        height: node.height
      })
    }

    if (node.children) {
      for (const child of node.children) {
        visit(child, node.id)
      }
    }
  }

  for (const child of doc.children ?? []) {
    visit(child, null)
  }
  return results
}

function trimDepth(node: PenNode, currentDepth: number, maxDepth: number): PenNode {
  if (currentDepth >= maxDepth) {
    const { children, ...rest } = node
    return { ...rest, ...(children && children.length > 0 ? { childrenCount: children.length } as any : {}) }
  }
  if (!node.children) return node
  return {
    ...node,
    children: node.children.map((c) => trimDepth(c, currentDepth + 1, maxDepth))
  }
}

// Tool implementations:
export async function handleGetDocumentOutline(args: { filePath?: string; depth?: number }, cwd?: string) {
  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)
  const outline = buildDocumentOutline(doc, args.depth ?? 3)
  return {
    filePath: file,
    outline: outline || 'Canvas is empty.'
  }
}

export async function handleGetNode(args: { id: string; filePath?: string; depth?: number }, cwd?: string) {
  if (!args.id) throw new Error('`id` parameter is required.')
  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)
  const node = findNodeById(doc.children ?? [], args.id)
  if (!node) {
    throw new Error(`Node with id "${args.id}" not found in ${file}.`)
  }
  const maxDepth = args.depth !== undefined ? args.depth : 2
  const trimmed = trimDepth(node, 0, maxDepth)
  return { filePath: file, node: trimmed }
}

export async function handleFindNodes(
  args: { namePattern?: string; type?: string; textContent?: string; filePath?: string },
  cwd?: string
) {
  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)
  const matches = searchNodesInDoc(doc, args)
  return { filePath: file, count: matches.length, nodes: matches }
}

export async function handleInsertElement(
  args: { parentId: string; node: Partial<PenNode>; index?: number; filePath?: string },
  cwd?: string
) {
  if (!args.parentId) throw new Error('`parentId` parameter is required.')
  if (!args.node || !args.node.type) throw new Error('`node` object with `type` is required.')

  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)

  const parent = findNodeById(doc.children ?? [], args.parentId)
  if (!parent && args.parentId !== 'root') {
    throw new Error(`Parent node "${args.parentId}" not found in ${file}.`)
  }

  const newNode: PenNode = {
    id: args.node.id || genId(args.node.type),
    type: args.node.type,
    name: args.node.name || `${args.node.type} ${args.node.id || ''}`.trim(),
    ...args.node
  }

  let nextChildren: PenNode[]
  if (args.parentId === 'root') {
    nextChildren = [...(doc.children ?? [])]
    if (typeof args.index === 'number' && args.index >= 0) {
      nextChildren.splice(args.index, 0, newNode)
    } else {
      nextChildren.push(newNode)
    }
  } else {
    nextChildren = insertNodeInTree(doc.children ?? [], args.parentId, newNode)
  }

  const updatedDoc: PenDocument = { ...doc, children: nextChildren }
  await saveDocument(file, updatedDoc)

  return {
    success: true,
    nodeId: newNode.id,
    name: newNode.name,
    type: newNode.type,
    parentId: args.parentId,
    message: `Inserted node "${newNode.name}" (${newNode.id}) into "${args.parentId}".`
  }
}

export async function handlePatchNode(
  args: { id: string; patch: Record<string, unknown>; filePath?: string },
  cwd?: string
) {
  if (!args.id) throw new Error('`id` parameter is required.')
  if (!args.patch || typeof args.patch !== 'object') throw new Error('`patch` object is required.')

  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)

  const node = findNodeById(doc.children ?? [], args.id)
  if (!node) {
    throw new Error(`Node "${args.id}" not found in ${file}.`)
  }

  // Prevent overwriting children directly via patch - use insert/replace for children
  const { children, ...safePatch } = args.patch as any
  const nextChildren = updateNodeInTree(doc.children ?? [], args.id, safePatch)

  const updatedDoc: PenDocument = { ...doc, children: nextChildren }
  await saveDocument(file, updatedDoc)

  return {
    success: true,
    id: args.id,
    name: node.name,
    updatedProperties: Object.keys(safePatch),
    message: `Successfully patched properties [${Object.keys(safePatch).join(', ')}] on node "${args.id}".`
  }
}

export async function handleReplaceElement(
  args: { id: string; newNode: Partial<PenNode>; filePath?: string },
  cwd?: string
) {
  if (!args.id) throw new Error('`id` parameter is required.')
  if (!args.newNode || !args.newNode.type) throw new Error('`newNode` with `type` is required.')

  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)

  const existing = findNodeById(doc.children ?? [], args.id)
  if (!existing) {
    throw new Error(`Node "${args.id}" to replace not found in ${file}.`)
  }

  const replacement: PenNode = {
    id: args.newNode.id || args.id,
    name: args.newNode.name || existing.name,
    type: args.newNode.type,
    ...args.newNode
  }

  function replaceInTree(nodes: PenNode[]): PenNode[] {
    return nodes.map((node) => {
      if (node.id === args.id) return replacement
      if (node.children) {
        return { ...node, children: replaceInTree(node.children) }
      }
      return node
    })
  }

  const nextChildren = replaceInTree(doc.children ?? [])
  const updatedDoc: PenDocument = { ...doc, children: nextChildren }
  await saveDocument(file, updatedDoc)

  return {
    success: true,
    replacedId: args.id,
    newId: replacement.id,
    name: replacement.name,
    message: `Successfully replaced node "${args.id}" with "${replacement.name}" (${replacement.id}).`
  }
}

export async function handleDeleteElement(args: { id: string; filePath?: string }, cwd?: string) {
  if (!args.id) throw new Error('`id` parameter is required.')

  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)

  const node = findNodeById(doc.children ?? [], args.id)
  if (!node) {
    throw new Error(`Node "${args.id}" not found in ${file}.`)
  }

  const nextChildren = deleteNodeInTree(doc.children ?? [], args.id)
  const updatedDoc: PenDocument = { ...doc, children: nextChildren }
  await saveDocument(file, updatedDoc)

  return {
    success: true,
    id: args.id,
    name: node.name,
    message: `Successfully deleted node "${node.name || args.id}" (${args.id}).`
  }
}

export async function handleMoveElement(
  args: { id: string; targetParentId?: string; index?: number; filePath?: string },
  cwd?: string
) {
  if (!args.id) throw new Error('`id` parameter is required.')

  const file = await resolveTargetFile(args.filePath, cwd)
  const doc = await loadDocument(file)

  const node = findNodeById(doc.children ?? [], args.id)
  if (!node) {
    throw new Error(`Node "${args.id}" not found in ${file}.`)
  }

  // Remove node first
  let nextChildren = deleteNodeInTree(doc.children ?? [], args.id)

  const targetParent = args.targetParentId
    ? findNodeById(nextChildren, args.targetParentId)
    : findParentOf(doc.children ?? [], args.id)?.parent

  if (args.targetParentId && !targetParent && args.targetParentId !== 'root') {
    throw new Error(`Target parent "${args.targetParentId}" not found in ${file}.`)
  }

  if (args.targetParentId === 'root' || (!args.targetParentId && !targetParent)) {
    if (typeof args.index === 'number' && args.index >= 0) {
      nextChildren.splice(args.index, 0, node)
    } else {
      nextChildren.push(node)
    }
  } else if (targetParent) {
    nextChildren = insertNodeInTree(nextChildren, targetParent.id, node)
  }

  const updatedDoc: PenDocument = { ...doc, children: nextChildren }
  await saveDocument(file, updatedDoc)

  return {
    success: true,
    id: args.id,
    targetParentId: args.targetParentId || targetParent?.id || 'root',
    message: `Successfully moved node "${args.id}".`
  }
}
