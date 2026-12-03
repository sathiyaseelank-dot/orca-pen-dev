import { CHEVRON_DOWN, CHEVRON_RIGHT, NODE_ICONS, TOOL_ICONS } from './icons'
import {
  countNodes,
  findNodeById,
  genId,
  insertNodeInTree,
  type PenDocument,
  type PenNode
} from './pen-model'

declare const orca: {
  plugin: {
    request: (method: string, params?: unknown) => Promise<unknown>
  }
}

export type LeftTab = 'layers' | 'variables' | 'components' | 'document' | 'files' | 'ai'

export interface LeftPanelDeps {
  panelLeft: HTMLElement
  leftTitle: HTMLElement
  layerCount: HTMLElement
  treeList: HTMLElement
  getDocument: () => PenDocument
  getSelectedId: () => string | null
  getActiveTab: () => LeftTab
  getExpandedIds: () => Set<string>
  isReadOnly: () => boolean
  onSelectNode: (id: string | null) => void
  onFocusNode: (id: string) => void
  onCommitDoc: (nextDoc: PenDocument) => void
  onSaveDocState: () => void
  onTabChange: (tab: LeftTab) => void
}

export interface LeftPanelHandle {
  render: () => void
  setTab: (tab: LeftTab) => void
  expandAncestors: (targetId: string) => void
}

export function createLeftPanel(deps: LeftPanelDeps): LeftPanelHandle {
  const {
    panelLeft,
    leftTitle,
    layerCount,
    treeList,
    getDocument,
    getSelectedId,
    getActiveTab,
    getExpandedIds,
    isReadOnly,
    onSelectNode,
    onFocusNode,
    onCommitDoc,
    onSaveDocState,
    onTabChange
  } = deps

  let nonAiWidth: string | null = null

  const expandAncestors = (targetId: string) => {
    const doc = getDocument()
    const expandedIds = getExpandedIds()
    const walk = (nodes: PenNode[], path: string[]): boolean => {
      for (const n of nodes) {
        if (n.id === targetId) {
          for (const ancestor of path) expandedIds.add(ancestor)
          return true
        }
        if (n.children && walk(n.children, [...path, n.id])) return true
      }
      return false
    }
    walk(doc.children, [])
  }

  const renderFilesTab = async () => {
    treeList.innerHTML = '<div style="padding:14px;font-size:11px;opacity:0.6;">Loading recent files...</div>'
    try {
      const res = (await orca.plugin.request('pen.getRecentFiles')) as {
        files: Array<{ name: string; path: string; displayPath: string; mtime: number }>
      }
      const files = res?.files ?? []
      treeList.innerHTML = `
        <div style="padding:6px 0;display:flex;flex-direction:column;gap:2px;">
          <div class="tree-row" id="editor-btn-new-file" style="cursor:pointer;padding-left:12px;font-weight:500;">
            <span class="tree-icon" style="color:var(--orca-muted-foreground);">${TOOL_ICONS.plus}</span>
            <span class="tree-name">New .pen file</span>
          </div>
          <div style="margin-top:4px;">
            ${files.length === 0 ? '<div style="padding:8px 12px;font-size:11px;opacity:0.5;">No recent files</div>' : ''}
            ${files
              .map(
                (f) => `
              <div class="tree-row editor-file-item" data-path="${f.path}" style="cursor:pointer;padding-left:12px;display:flex;align-items:baseline;gap:6px;">
                <span class="tree-icon" style="flex-shrink:0;">${TOOL_ICONS.files}</span>
                <span class="tree-name" style="flex-shrink:0;max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${f.name}</span>
                <span style="font-size:10px;opacity:0.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;">${f.displayPath}</span>
              </div>
            `
              )
              .join('')}
          </div>
          ${
            files.length > 0
              ? `
            <div class="tree-row" id="editor-btn-clear-recent" style="cursor:pointer;padding-left:12px;opacity:0.65;font-size:11px;margin-top:2px;">
              <span class="tree-name">Clear Recent Files</span>
            </div>
          `
              : ''
          }
          <div style="height:1px;background:var(--orca-border,rgba(0,0,0,0.08));margin:8px 12px;"></div>
          <div style="padding:2px 12px 6px;font-size:10px;font-weight:600;opacity:0.5;text-transform:uppercase;letter-spacing:0.5px;">Templates</div>
          ${[
            { id: 'welcome', label: 'Welcome' },
            { id: 'shadcn', label: 'Shadcn UI' },
            { id: 'halo', label: 'Halo' },
            { id: 'lunaris', label: 'Lunaris' },
            { id: 'nitro', label: 'Nitro' },
            { id: 'demo', label: 'Demo' }
          ]
            .map(
              (t) => `
            <div class="tree-row editor-template-item" data-template="${t.id}" style="cursor:pointer;padding-left:12px;">
              <span class="tree-icon">🎨</span>
              <span class="tree-name">${t.label}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `

      treeList.querySelector('#editor-btn-new-file')?.addEventListener('click', () => {
        void orca.plugin.request('pen.newFile')
      })
      treeList.querySelector('#editor-btn-clear-recent')?.addEventListener('click', async () => {
        await orca.plugin.request('pen.clearRecentFiles')
        void renderFilesTab()
      })
      treeList.querySelectorAll('.editor-file-item').forEach((el) => {
        el.addEventListener('click', () => {
          const p = (el as HTMLElement).dataset.path
          if (p) void orca.plugin.request('pen.openFile', { path: p })
        })
      })
      treeList.querySelectorAll('.editor-template-item').forEach((el) => {
        el.addEventListener('click', () => {
          const id = (el as HTMLElement).dataset.template
          if (id) void orca.plugin.request('pen.openTemplate', { templateId: id })
        })
      })
    } catch {
      treeList.innerHTML = `<div style="padding:14px;font-size:11px;color:var(--orca-destructive,#ef4444);">Failed to load files</div>`
    }
  }

  const render = () => {
    treeList.innerHTML = ''
    const activeTab = getActiveTab()
    const doc = getDocument()
    const selectedId = getSelectedId()
    const expandedIds = getExpandedIds()

    const titles: Record<LeftTab, string> = {
      layers: 'Layers',
      variables: 'Variables',
      components: 'Components',
      document: 'Document',
      files: 'Recent Files',
      ai: 'AI Assistant'
    }
    leftTitle.textContent = titles[activeTab]

    const aiMount = panelLeft.querySelector('#ai-panel-mount') as HTMLElement | null
    if (aiMount) {
      aiMount.style.display = activeTab === 'ai' ? 'flex' : 'none'
    }
    treeList.style.display = activeTab === 'ai' ? 'none' : ''

    if (activeTab === 'ai') {
      if (nonAiWidth === null && panelLeft.getBoundingClientRect().width < 360) {
        nonAiWidth = panelLeft.style.width || ''
        panelLeft.style.width = '360px'
      }
      layerCount.textContent = ''
      return
    }
    if (nonAiWidth !== null) {
      panelLeft.style.width = nonAiWidth
      nonAiWidth = null
    }

    if (activeTab === 'files') {
      layerCount.textContent = ''
      void renderFilesTab()
      return
    }

    if (activeTab === 'layers') {
      layerCount.textContent = String(countNodes(doc.children))
      const walk = (nodes: PenNode[], depth: number) => {
        for (const node of nodes) {
          const hasChildren = Boolean(node.children && node.children.length > 0)
          const isExpanded = expandedIds.has(node.id)
          const row = document.createElement('div')
          row.className = 'tree-row' + (node.id === selectedId ? ' selected' : '')
          row.style.paddingLeft = `${10 + depth * 14}px`
          if (node.enabled === false) row.style.opacity = '0.45'

          const chev = document.createElement('span')
          chev.className = 'tree-chevron'
          chev.innerHTML = hasChildren ? (isExpanded ? CHEVRON_DOWN : CHEVRON_RIGHT) : ''
          if (hasChildren) {
            chev.addEventListener('click', (e) => {
              e.stopPropagation()
              if (isExpanded) expandedIds.delete(node.id)
              else expandedIds.add(node.id)
              onSaveDocState()
              render()
            })
          }

          const icon = document.createElement('span')
          icon.className = 'tree-icon'
          icon.innerHTML = node.reusable ? NODE_ICONS.variants : NODE_ICONS[node.type] ?? '•'

          const name = document.createElement('span')
          name.className = 'tree-name'
          name.textContent = node.name || node.id

          row.append(chev, icon, name)
          row.addEventListener('click', () => {
            onSelectNode(node.id)
          })
          treeList.appendChild(row)

          if (hasChildren && isExpanded) {
            walk(node.children!, depth + 1)
          }
        }
      }
      walk(doc.children, 0)
      const activeRow = treeList.querySelector('.tree-row.selected') as HTMLElement | null
      if (activeRow) activeRow.scrollIntoView({ block: 'nearest' })
      return
    }

    if (activeTab === 'variables') {
      const entries = Object.entries(doc.variables ?? {})
      layerCount.textContent = String(entries.length)
      if (entries.length === 0) {
        treeList.innerHTML = '<div style="padding:14px;font-size:12px;opacity:0.55;">No variables defined</div>'
        return
      }
      for (const [k, def] of entries) {
        const row = document.createElement('div')
        row.className = 'tree-row'
        const val = Array.isArray(def.value) ? def.value[0]?.value : def.value
        const swatch =
          def.type === 'color' && typeof val === 'string'
            ? `<span style="width:12px;height:12px;border-radius:3px;background:${val};border:1px solid rgba(128,128,128,0.3);flex-shrink:0;"></span>`
            : `<span class="tree-icon">$</span>`
        row.innerHTML = `${swatch}<span class="tree-name">${k}</span><span style="font-size:11px;opacity:0.6;">${String(val ?? '')}</span>`
        treeList.appendChild(row)
      }
      return
    }

    if (activeTab === 'components') {
      const comps: PenNode[] = []
      const collect = (nodes: PenNode[]) => {
        for (const n of nodes) {
          if (n.reusable || n.type === 'variants') comps.push(n)
          if (n.children) collect(n.children)
        }
      }
      collect(doc.children)
      layerCount.textContent = String(comps.length)
      if (comps.length === 0) {
        treeList.innerHTML = '<div style="padding:14px;font-size:12px;opacity:0.55;">No reusable components</div>'
        return
      }
      for (const c of comps) {
        const row = document.createElement('div')
        row.className = 'tree-row' + (c.id === selectedId ? ' selected' : '')
        row.innerHTML = `<span class="tree-icon">${NODE_ICONS.variants}</span><span class="tree-name">${c.name || c.id}</span>`

        const insertBtn = document.createElement('button')
        insertBtn.className = 'btn-flat'
        insertBtn.style.cssText = 'padding:1px 6px;font-size:10px;flex-shrink:0;'
        insertBtn.textContent = '+ Use'
        insertBtn.title = 'Insert component instance onto canvas'
        insertBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          if (isReadOnly()) return
          const refId = genId('ref')
          const targetParent = selectedId && selectedId !== c.id ? findNodeById(doc.children, selectedId) : null
          const parentId =
            targetParent && (targetParent.type === 'frame' || targetParent.type === 'group') ? targetParent.id : null
          const refNode: PenNode = {
            id: refId,
            type: 'ref',
            name: c.name || 'Instance',
            ref: c.id,
            ...(parentId && targetParent?.type === 'frame' && targetParent.layout !== 'none'
              ? {}
              : { x: Math.round((c.x ?? 0) + (typeof c.width === 'number' ? c.width : 160) + 40), y: c.y ?? 40 })
          }
          onCommitDoc({ ...doc, children: insertNodeInTree(doc.children, parentId, refNode) })
          onSelectNode(refId)
          requestAnimationFrame(() => onFocusNode(refId))
        })
        row.appendChild(insertBtn)

        row.addEventListener('click', () => {
          onSelectNode(c.id)
          requestAnimationFrame(() => onFocusNode(c.id))
        })
        treeList.appendChild(row)
      }
      return
    }

    layerCount.textContent = `v${doc.version}`
    treeList.innerHTML = `
      <div style="padding:12px 14px;font-size:12px;line-height:1.7;opacity:0.85;">
        <div>Schema: <b>v${doc.version}</b></div>
        <div>Nodes: <b>${countNodes(doc.children)}</b></div>
        <div>Variables: <b>${Object.keys(doc.variables ?? {}).length}</b></div>
        <div>Mode: <b>${isReadOnly() ? 'Read-only' : 'Editable'}</b></div>
      </div>
    `
  }

  // Setup tab listeners
  panelLeft.querySelectorAll<HTMLButtonElement>('.tab-icon-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as LeftTab
      if (tab) {
        panelLeft.querySelectorAll('.tab-icon-btn').forEach((b) => b.classList.remove('active'))
        btn.classList.add('active')
        onTabChange(tab)
        render()
      }
    })
  })

  return {
    render,
    setTab: (tab: LeftTab) => {
      panelLeft.querySelectorAll('.tab-icon-btn').forEach((b) => {
        b.classList.toggle('active', (b as HTMLButtonElement).dataset.tab === tab)
      })
      onTabChange(tab)
      render()
    },
    expandAncestors
  }
}
