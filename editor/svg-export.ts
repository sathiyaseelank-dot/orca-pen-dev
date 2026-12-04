import type { PenDocument, ThemeMap } from './pen-model'
import { renderDocumentToCanvas } from './renderer'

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
