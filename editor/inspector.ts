import { NODE_ICONS } from './icons'
import {
  countNodes,
  findNodeById,
  type PenDocument,
  type PenNode,
  type ThemeMap
} from './pen-model'
import { extractPrimaryFillColor } from './renderer'

export interface InspectorDeps {
  propsTitle: HTMLElement
  propsBody: HTMLElement
  getDocument: () => PenDocument
  getSelectedId: () => string | null
  getActiveTheme: () => ThemeMap
  isReadOnly: () => boolean
  onPatchNode: (patch: Partial<PenNode>) => void
  onDeleteSelected: () => void
  onDuplicateSelected: () => void
}

export interface InspectorHandle {
  render: () => void
}

export function createInspector(deps: InspectorDeps): InspectorHandle {
  const {
    propsTitle,
    propsBody,
    getDocument,
    getSelectedId,
    getActiveTheme,
    isReadOnly,
    onPatchNode,
    onDeleteSelected,
    onDuplicateSelected
  } = deps

  const render = () => {
    propsBody.innerHTML = ''
    const doc = getDocument()
    const selectedId = getSelectedId()
    const activeTheme = getActiveTheme()
    const node = selectedId ? findNodeById(doc.children, selectedId) : null

    if (!node) {
      propsTitle.textContent = 'Document'
      const info = document.createElement('div')
      info.className = 'prop-section'
      info.innerHTML = `
        <div class="prop-section-title">Overview</div>
        <div style="opacity:0.75;line-height:1.6;">
          Version: <b>${doc.version}</b><br/>
          Layers: <b>${countNodes(doc.children)}</b><br/>
          Mode: <b>${isReadOnly() ? 'Read-only' : 'Editable'}</b>
        </div>
      `
      propsBody.appendChild(info)
      return
    }

    propsTitle.innerHTML = `<span class="tree-icon">${NODE_ICONS[node.type] ?? ''}</span><span>${
      node.type.charAt(0).toUpperCase() + node.type.slice(1)
    }</span>`

    const patchNode = (patch: Partial<PenNode>) => {
      if (isReadOnly()) return
      onPatchNode(patch)
    }

    // Create Component + Name + Duplicate/Delete
    const idSec = document.createElement('div')
    idSec.className = 'prop-section'
    const compBtn = document.createElement('button')
    compBtn.className = 'btn-flat'
    compBtn.style.width = '100%'
    compBtn.textContent = node.reusable ? '◇ Component (Reusable)' : '◇ Create Component'
    compBtn.onclick = () => patchNode({ reusable: !node.reusable })
    idSec.appendChild(compBtn)
    idSec.appendChild(makeTextField('Name', node.name ?? '', (v) => patchNode({ name: v })))
    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;gap:6px;margin-top:2px;'
    const dupBtn = document.createElement('button')
    dupBtn.className = 'btn-flat'
    dupBtn.style.flex = '1'
    dupBtn.textContent = 'Duplicate'
    dupBtn.onclick = onDuplicateSelected
    const delBtn = document.createElement('button')
    delBtn.className = 'btn-flat'
    delBtn.style.flex = '1'
    delBtn.style.color = '#ef4444'
    delBtn.textContent = 'Delete'
    delBtn.onclick = onDeleteSelected
    actions.append(dupBtn, delBtn)
    idSec.appendChild(actions)
    propsBody.appendChild(idSec)

    // Position
    const posSec = document.createElement('div')
    posSec.className = 'prop-section'
    posSec.innerHTML = `<div class="prop-section-title">Position</div>`
    const posGrid = document.createElement('div')
    posGrid.className = 'prop-grid'
    posGrid.append(
      makePillNumber('X', node.x ?? 0, (v) => patchNode({ x: v })),
      makePillNumber('Y', node.y ?? 0, (v) => patchNode({ y: v })),
      makePillNumber('∠', typeof node.rotation === 'number' ? node.rotation : 0, (v) => patchNode({ rotation: v }))
    )
    const flipSeg = document.createElement('div')
    flipSeg.className = 'seg-group'
    const rot90Btn = document.createElement('button')
    rot90Btn.className = 'seg-btn'
    rot90Btn.textContent = '↻'
    rot90Btn.title = 'Rotate +90°'
    rot90Btn.onclick = () =>
      patchNode({ rotation: ((typeof node.rotation === 'number' ? node.rotation : 0) + 90) % 360 })
    const flipXBtn = document.createElement('button')
    flipXBtn.className = 'seg-btn' + (node.flipX ? ' active' : '')
    flipXBtn.textContent = '⇆'
    flipXBtn.title = 'Flip Horizontal'
    flipXBtn.onclick = () => patchNode({ flipX: !node.flipX })
    const flipYBtn = document.createElement('button')
    flipYBtn.className = 'seg-btn' + (node.flipY ? ' active' : '')
    flipYBtn.textContent = '⇅'
    flipYBtn.title = 'Flip Vertical'
    flipYBtn.onclick = () => patchNode({ flipY: !node.flipY })
    flipSeg.append(rot90Btn, flipXBtn, flipYBtn)
    posGrid.appendChild(flipSeg)
    posSec.appendChild(posGrid)
    propsBody.appendChild(posSec)

    // Layout
    const laySec = document.createElement('div')
    laySec.className = 'prop-section'
    laySec.innerHTML = `<div class="prop-section-title">Layout</div><div class="prop-sublabel">Dimensions</div>`
    const dimGrid = document.createElement('div')
    dimGrid.className = 'prop-grid'
    dimGrid.append(
      makePillDim('W', node.width, (v) => patchNode({ width: v })),
      makePillDim('H', node.height, (v) => patchNode({ height: v }))
    )
    laySec.appendChild(dimGrid)

    const fillChecks = document.createElement('div')
    fillChecks.className = 'prop-grid'
    const fwLabel = document.createElement('label')
    fwLabel.className = 'check-row'
    const fwCheck = document.createElement('input')
    fwCheck.type = 'checkbox'
    fwCheck.checked = node.width === 'fill_container'
    fwCheck.onchange = () => patchNode({ width: fwCheck.checked ? 'fill_container' : 200 })
    fwLabel.append(fwCheck, document.createTextNode('Fill Width'))

    const fhLabel = document.createElement('label')
    fhLabel.className = 'check-row'
    const fhCheck = document.createElement('input')
    fhCheck.type = 'checkbox'
    fhCheck.checked = node.height === 'fill_container'
    fhCheck.onchange = () => patchNode({ height: fhCheck.checked ? 'fill_container' : 100 })
    fhLabel.append(fhCheck, document.createTextNode('Fill Height'))
    fillChecks.append(fwLabel, fhLabel)
    laySec.appendChild(fillChecks)

    if (node.type === 'frame' || node.type === 'variants') {
      const resLbl = document.createElement('div')
      resLbl.className = 'prop-sublabel'
      resLbl.textContent = 'Direction'
      laySec.appendChild(resLbl)
      const dirSeg = document.createElement('div')
      dirSeg.className = 'seg-group'
      for (const [val, lbl] of [
        ['none', 'Free'],
        ['horizontal', '→ Horiz'],
        ['vertical', '↓ Vert']
      ] as const) {
        const b = document.createElement('button')
        b.className = 'seg-btn' + ((node.layout ?? 'horizontal') === val ? ' active' : '')
        b.textContent = lbl
        b.onclick = () => patchNode({ layout: val })
        dirSeg.appendChild(b)
      }
      laySec.appendChild(dirSeg)

      const lgrid = document.createElement('div')
      lgrid.className = 'prop-grid'
      lgrid.append(
        makePillNumber('Gap', typeof node.gap === 'number' ? node.gap : 0, (v) => patchNode({ gap: v })),
        makePillText('Pad', Array.isArray(node.padding) ? node.padding.join(',') : String(node.padding ?? 0), (v) => {
          const parts = v
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => !Number.isNaN(n))
          if (parts.length === 1) patchNode({ padding: parts[0] })
          else if (parts.length === 2) patchNode({ padding: [parts[0], parts[1]] })
          else if (parts.length === 4) patchNode({ padding: [parts[0], parts[1], parts[2], parts[3]] })
        }),
        makeSelectField(
          'Justify',
          node.justifyContent ?? 'start',
          ['start', 'center', 'end', 'space_between', 'space_around'],
          (v) => patchNode({ justifyContent: v as PenNode['justifyContent'] })
        ),
        makeSelectField('Align', node.alignItems ?? 'start', ['start', 'center', 'end'], (v) =>
          patchNode({ alignItems: v as PenNode['alignItems'] })
        )
      )
      laySec.appendChild(lgrid)
    }
    propsBody.appendChild(laySec)

    // Appearance
    const appSec = document.createElement('div')
    appSec.className = 'prop-section'
    const appHead = document.createElement('div')
    appHead.className = 'prop-section-head'
    appHead.innerHTML = `<span class="prop-section-title">Appearance</span>`
    const visBtn = document.createElement('button')
    visBtn.className = 'icon-btn-sm'
    visBtn.title = node.enabled === false ? 'Show' : 'Hide'
    visBtn.textContent = node.enabled === false ? '🚫' : '👁'
    visBtn.onclick = () => patchNode({ enabled: node.enabled === false ? true : false })
    appHead.appendChild(visBtn)
    appSec.appendChild(appHead)
    const appGrid = document.createElement('div')
    appGrid.className = 'prop-grid'
    appGrid.append(
      makePillNumber('◐', Math.round((typeof node.opacity === 'number' ? node.opacity : 1) * 100), (v) =>
        patchNode({ opacity: Math.min(1, Math.max(0, v / 100)) })
      ),
      makePillNumber('⌜⌟', typeof node.cornerRadius === 'number' ? node.cornerRadius : 0, (v) =>
        patchNode({ cornerRadius: v })
      )
    )
    appSec.appendChild(appGrid)
    propsBody.appendChild(appSec)

    // Fill
    const fillSec = document.createElement('div')
    fillSec.className = 'prop-section'
    const fillHead = document.createElement('div')
    fillHead.className = 'prop-section-head'
    fillHead.innerHTML = `<span class="prop-section-title">Fill</span>`
    const addFillBtn = document.createElement('button')
    addFillBtn.className = 'icon-btn-sm'
    addFillBtn.textContent = '+'
    addFillBtn.title = 'Set Fill'
    addFillBtn.onclick = () => patchNode({ fill: '#6366f1' })
    fillHead.appendChild(addFillBtn)
    fillSec.appendChild(fillHead)
    const currentFill = extractPrimaryFillColor(node.fill, doc.variables, activeTheme) ?? ''
    fillSec.appendChild(
      makeFillRow(typeof node.fill === 'string' ? node.fill : currentFill, currentFill || '#0E0F12', (v) =>
        patchNode({ fill: v || undefined })
      )
    )
    propsBody.appendChild(fillSec)

    // Stroke
    const strokeSec = document.createElement('div')
    strokeSec.className = 'prop-section'
    strokeSec.innerHTML = `<div class="prop-section-head"><span class="prop-section-title">Stroke</span></div>`
    const currentStroke = extractPrimaryFillColor(node.stroke, doc.variables, activeTheme) ?? ''
    strokeSec.appendChild(
      makeFillRow(typeof node.stroke === 'string' ? node.stroke : currentStroke, currentStroke || '#E3E4E8', (v) =>
        patchNode({ stroke: v || undefined })
      )
    )
    strokeSec.appendChild(
      makePillNumber('Width', typeof node.strokeWidth === 'number' ? node.strokeWidth : 0, (v) =>
        patchNode({ strokeWidth: v })
      )
    )
    propsBody.appendChild(strokeSec)

    // Typography
    if (node.type === 'text' || node.type === 'note') {
      const txtSec = document.createElement('div')
      txtSec.className = 'prop-section'
      txtSec.innerHTML = `<div class="prop-section-title">Typography</div>`
      const ta = document.createElement('textarea')
      ta.className = 'prop-textarea'
      ta.value = node.content ?? ''
      ta.addEventListener('change', () => patchNode({ content: ta.value }))
      txtSec.appendChild(ta)
      if (node.type === 'text') {
        const ffInp = document.createElement('input')
        ffInp.className = 'prop-input'
        ffInp.value = node.fontFamily ?? 'Inter'
        ffInp.addEventListener('change', () => patchNode({ fontFamily: ffInp.value }))
        txtSec.appendChild(ffInp)

        const tgrid = document.createElement('div')
        tgrid.className = 'prop-grid'
        const wSel = document.createElement('select')
        wSel.className = 'prop-select'
        for (const [val, lbl] of [
          ['normal', 'Regular'],
          ['500', 'Medium'],
          ['600', 'Semi Bold'],
          ['700', 'Bold'],
          ['800', 'Extra Bold']
        ] as const) {
          const opt = document.createElement('option')
          opt.value = val
          opt.textContent = lbl
          if (String(node.fontWeight ?? 'normal') === val || (val === 'normal' && node.fontWeight === '400'))
            opt.selected = true
          wSel.appendChild(opt)
        }
        wSel.addEventListener('change', () => patchNode({ fontWeight: wSel.value }))
        tgrid.append(
          wSel,
          makePillNumber('AA', typeof node.fontSize === 'number' ? node.fontSize : 14, (v) =>
            patchNode({ fontSize: v })
          ),
          makePillNumber('↕', typeof node.lineHeight === 'number' ? node.lineHeight : 1.3, (v) =>
            patchNode({ lineHeight: v }), 0.1
          ),
          makePillNumber('|A|', typeof node.letterSpacing === 'number' ? node.letterSpacing : 0, (v) =>
            patchNode({ letterSpacing: v }), 0.2
          )
        )
        txtSec.appendChild(tgrid)

        const alignRow = document.createElement('div')
        alignRow.className = 'prop-grid'
        const hSeg = document.createElement('div')
        hSeg.className = 'seg-group'
        for (const [val, lbl] of [
          ['left', '⫷'],
          ['center', '⫶'],
          ['right', '⫸'],
          ['justify', '☰']
        ] as const) {
          const b = document.createElement('button')
          b.className = 'seg-btn' + ((node.textAlign ?? 'left') === val ? ' active' : '')
          b.textContent = lbl
          b.onclick = () => patchNode({ textAlign: val })
          hSeg.appendChild(b)
        }
        const vSeg = document.createElement('div')
        vSeg.className = 'seg-group'
        for (const [val, lbl] of [
          ['top', '⊤'],
          ['middle', '┼'],
          ['bottom', '⊥']
        ] as const) {
          const b = document.createElement('button')
          b.className = 'seg-btn' + ((node.textAlignVertical ?? 'top') === val ? ' active' : '')
          b.textContent = lbl
          b.onclick = () => patchNode({ textAlignVertical: val })
          vSeg.appendChild(b)
        }
        alignRow.append(hSeg, vSeg)
        txtSec.appendChild(alignRow)

        txtSec.appendChild(
          makeSelectField('Growth', node.textGrowth ?? 'auto', ['auto', 'fixed-width', 'fixed-width-height'], (v) =>
            patchNode({ textGrowth: v as PenNode['textGrowth'] })
          )
        )
      }
      propsBody.appendChild(txtSec)
    }

    // Code preview (HTML + Tailwind)
    const codeSec = document.createElement('div')
    codeSec.className = 'prop-section'
    codeSec.innerHTML = `<div class="prop-section-head"><span class="prop-section-title">Code (HTML + Tailwind)</span></div>`
    const pre = document.createElement('div')
    pre.className = 'code-preview'
    pre.textContent = buildTailwindSnippet(node)
    codeSec.appendChild(pre)
    propsBody.appendChild(codeSec)
  }

  return {
    render
  }
}

// -------------------------------------------------- Sub-section builders

export function makePillText(prefix: string, value: string, onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = value
  inp.addEventListener('change', () => onChange(inp.value))
  wrap.appendChild(inp)
  return wrap
}

export function makePillNumber(
  prefix: string,
  value: number,
  onChange: (v: number) => void,
  step = 1
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.type = 'number'
  inp.step = String(step)
  inp.className = 'pill-input'
  inp.value = String(value)
  inp.addEventListener('change', () => {
    const n = Number(inp.value)
    if (Number.isFinite(n)) onChange(n)
  })
  wrap.appendChild(inp)
  return wrap
}

export function makePillDim(
  prefix: string,
  value: number | string | undefined,
  onChange: (v: number | string) => void
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'pill-input-wrap'
  wrap.innerHTML = `<span class="pill-prefix">${prefix}</span>`
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = value !== undefined ? String(value) : ''
  inp.placeholder = 'auto'
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return
    const num = Number(raw)
    onChange(Number.isFinite(num) ? num : raw)
  })
  wrap.appendChild(inp)
  return wrap
}

export function makeFillRow(textVal: string, swatchHex: string, onChange: (v: string) => void): HTMLElement {
  const row = document.createElement('div')
  row.className = 'fill-row'
  const picker = document.createElement('input')
  picker.type = 'color'
  picker.className = 'color-swatch'
  picker.value = /^#[0-9a-f]{6}$/i.test(swatchHex) ? swatchHex : '#0E0F12'
  const inp = document.createElement('input')
  inp.className = 'pill-input'
  inp.value = textVal.replace(/^#/, '')
  inp.placeholder = 'none'
  const clearBtn = document.createElement('button')
  clearBtn.className = 'icon-btn-sm'
  clearBtn.textContent = '−'
  clearBtn.title = 'Clear'
  clearBtn.onclick = () => {
    inp.value = ''
    onChange('')
  }
  picker.addEventListener('input', () => {
    inp.value = picker.value.replace(/^#/, '')
    onChange(picker.value)
  })
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return onChange('')
    onChange(/^[0-9a-f]{3,8}$/i.test(raw) ? `#${raw}` : raw)
  })
  row.append(picker, inp, clearBtn)
  return row
}

export function buildTailwindSnippet(node: PenNode): string {
  const cls: string[] = []
  if (node.layout === 'vertical') cls.push('flex flex-col')
  else if (node.layout === 'horizontal') cls.push('flex flex-row')
  if (typeof node.gap === 'number') cls.push(`gap-[${node.gap}px]`)
  if (typeof node.cornerRadius === 'number' && node.cornerRadius > 0) cls.push(`rounded-[${node.cornerRadius}px]`)
  if (typeof node.fill === 'string') cls.push(node.type === 'text' ? `text-[${node.fill}]` : `bg-[${node.fill}]`)
  if (typeof node.fontSize === 'number') cls.push(`text-[${node.fontSize}px]`)
  if (node.type === 'text') return `<p className="${cls.join(' ')}">${node.content ?? ''}</p>`
  return `<div className="${cls.join(' ')}" />`
}

export function makeTextField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = value
  inp.addEventListener('change', () => onChange(inp.value))
  wrap.appendChild(inp)
  return wrap
}

export function makeNumberField(label: string, value: number, onChange: (v: number) => void, step = 1): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.type = 'number'
  inp.step = String(step)
  inp.className = 'prop-input'
  inp.value = String(value)
  inp.addEventListener('change', () => {
    const n = Number(inp.value)
    if (Number.isFinite(n)) onChange(n)
  })
  wrap.appendChild(inp)
  return wrap
}

export function makeDimField(
  label: string,
  value: number | string | undefined,
  onChange: (v: number | string) => void
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = value !== undefined ? String(value) : ''
  inp.placeholder = 'auto'
  inp.addEventListener('change', () => {
    const raw = inp.value.trim()
    if (!raw) return
    const num = Number(raw)
    onChange(Number.isFinite(num) ? num : raw)
  })
  wrap.appendChild(inp)
  return wrap
}

export function makeSelectField(
  label: string,
  value: string,
  options: string[],
  onChange: (v: string) => void
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const sel = document.createElement('select')
  sel.className = 'prop-select'
  for (const o of options) {
    const opt = document.createElement('option')
    opt.value = o
    opt.textContent = o
    if (o === value) opt.selected = true
    sel.appendChild(opt)
  }
  sel.addEventListener('change', () => onChange(sel.value))
  wrap.appendChild(sel)
  return wrap
}

export function makeColorField(
  label: string,
  textVal: string,
  swatchHex: string,
  onChange: (v: string) => void
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-field'
  wrap.innerHTML = `<label>${label}</label>`
  const row = document.createElement('div')
  row.className = 'color-row'
  const picker = document.createElement('input')
  picker.type = 'color'
  picker.className = 'color-swatch'
  picker.value = /^#[0-9a-f]{6}$/i.test(swatchHex) ? swatchHex : '#6366f1'
  const inp = document.createElement('input')
  inp.className = 'prop-input'
  inp.value = textVal
  inp.placeholder = 'none or #hex or $var'
  picker.addEventListener('input', () => {
    inp.value = picker.value
    onChange(picker.value)
  })
  inp.addEventListener('change', () => onChange(inp.value.trim()))
  row.append(picker, inp)
  wrap.appendChild(row)
  return wrap
}
