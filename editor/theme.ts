import type { PenDocument, ThemeMap } from './pen-model'

export function initDefaultTheme(doc: PenDocument, activeTheme: ThemeMap) {
  if (!doc.themes) return
  for (const [axis, values] of Object.entries(doc.themes)) {
    if (!activeTheme[axis] && values.length > 0) {
      activeTheme[axis] = values[0]
    }
  }
}

export function renderThemeControls(
  themeControls: HTMLElement,
  doc: PenDocument,
  activeTheme: ThemeMap,
  onThemeChange: () => void
) {
  themeControls.innerHTML = ''
  if (!doc.themes || Object.keys(doc.themes).length === 0) {
    themeControls.style.display = 'none'
    return
  }
  themeControls.style.display = 'flex'
  for (const [axis, values] of Object.entries(doc.themes)) {
    const sel = document.createElement('select')
    sel.className = 'prop-select'
    sel.style.width = 'auto'
    sel.style.padding = '2px 5px'
    sel.style.fontSize = '11px'
    for (const v of values) {
      const opt = document.createElement('option')
      opt.value = v
      opt.textContent = v
      if (activeTheme[axis] === v) opt.selected = true
      sel.appendChild(opt)
    }
    sel.addEventListener('change', () => {
      activeTheme[axis] = sel.value
      onThemeChange()
    })
    themeControls.appendChild(sel)
  }
}
