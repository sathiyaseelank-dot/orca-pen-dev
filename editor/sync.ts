import { parsePenDocument, serializePenDocument, type PenDocument, type PenNode } from './pen-model'

function mergeNodeArrays(base: PenNode[], outside: PenNode[], mine: PenNode[]): PenNode[] {
  const baseMap = new Map(base.map((n) => [n.id, JSON.stringify(n)]))
  const outsideMap = new Map(outside.map((n) => [n.id, n]))
  const mineMap = new Map(mine.map((n) => [n.id, n]))

  const result: PenNode[] = []
  const seen = new Set<string>()

  // Start with outside order, merging per-node changes
  for (const outNode of outside) {
    seen.add(outNode.id)
    const myNode = mineMap.get(outNode.id)
    if (!myNode) {
      // Deleted in mine, unless newly added in outside
      if (!baseMap.has(outNode.id)) {
        result.push(outNode)
      }
      continue
    }
    const baseStr = baseMap.get(outNode.id)
    const outStr = JSON.stringify(outNode)
    const myStr = JSON.stringify(myNode)
    if (outStr === baseStr) {
      result.push(myNode)
    } else if (myStr === baseStr) {
      result.push(outNode)
    } else {
      // Both modified same node: merge children recursively, prefer mine properties on top
      const baseNode = base.find((n) => n.id === outNode.id)
      const mergedChildren =
        outNode.children || myNode.children
          ? mergeNodeArrays(baseNode?.children ?? [], outNode.children ?? [], myNode.children ?? [])
          : undefined
      result.push({
        ...outNode,
        ...myNode,
        ...(mergedChildren !== undefined ? { children: mergedChildren } : {})
      })
    }
  }

  // Append nodes newly added in mine
  for (const myNode of mine) {
    if (!seen.has(myNode.id) && !baseMap.has(myNode.id)) {
      result.push(myNode)
    }
  }

  return result
}

/** 3-way merge for `.pen` JSON documents by node `id`. */
export function mergePenDocument(baseText: string, outsideText: string, mineText: string): string {
  if (mineText === baseText) return outsideText
  if (outsideText === baseText) return mineText

  const baseParsed = parsePenDocument(baseText)
  const outParsed = parsePenDocument(outsideText)
  const myParsed = parsePenDocument(mineText)

  if (!baseParsed.ok || !outParsed.ok || !myParsed.ok) {
    return outsideText
  }

  const base = baseParsed.doc
  const out = outParsed.doc
  const mine = myParsed.doc

  const merged: PenDocument = {
    version: mine.version || out.version,
    ...(out.themes || mine.themes ? { themes: { ...out.themes, ...mine.themes } } : {}),
    ...(out.imports || mine.imports ? { imports: { ...out.imports, ...mine.imports } } : {}),
    ...(out.variables || mine.variables ? { variables: { ...out.variables, ...mine.variables } } : {}),
    children: mergeNodeArrays(base.children, out.children, mine.children)
  }

  return serializePenDocument(merged)
}

/** The only code that talks to Orca: sends edits, keeps unsaved typing, merges outside writes. */
export function start() {
  const document = orca.document
  if (!document) {
    throw new Error('this file runs as a custom editor')
  }
  return document.session<string>({ merge: mergePenDocument })
}
