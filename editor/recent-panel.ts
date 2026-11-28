// Recent files and templates panel for pen.dev (matching Orca / VSCode pen.dev sidebar)

interface RecentFileItem {
  name: string
  path: string
  displayPath: string
  mtime: number
}

const TEMPLATES = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'shadcn', label: 'Shadcn UI' },
  { id: 'halo', label: 'Halo' },
  { id: 'lunaris', label: 'Lunaris' },
  { id: 'nitro', label: 'Nitro' },
  { id: 'demo', label: 'Demo' }
]

const ICONS = {
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  pen: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  clear: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
  palette: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>'
}

const style = document.createElement('style')
style.textContent = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow-x: hidden; overflow-y: auto;
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
    background: var(--orca-background, #18181b);
    color: var(--orca-foreground, #e4e4e7);
    user-select: none;
    font-size: 12px;
  }
  .sidebar-container {
    display: flex; flex-direction: column; width: 100%; min-height: 100%;
    padding: 6px 0;
  }
  .sidebar-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 12px 6px 14px;
    font-size: 11px; font-weight: 600; letter-spacing: 0.5px;
    color: var(--orca-muted-foreground, #71717a);
    text-transform: uppercase;
  }
  .header-btn {
    background: none; border: none; padding: 3px; cursor: pointer;
    color: var(--orca-muted-foreground, #71717a); border-radius: 4px;
    display: flex; align-items: center; justify-content: center;
  }
  .header-btn:hover {
    color: var(--orca-foreground, #e4e4e7);
    background: var(--orca-muted, rgba(128,128,128,0.12));
  }
  .nav-item {
    display: flex; align-items: center; gap: 8px;
    padding: 6px 14px; cursor: pointer;
    color: var(--orca-foreground, #e4e4e7);
    transition: background 0.12s ease;
    text-decoration: none;
    min-height: 28px;
  }
  .nav-item:hover {
    background: var(--orca-muted, rgba(128,128,128,0.1));
  }
  .nav-item.active {
    background: var(--orca-accent-subtle, rgba(99, 102, 241, 0.15));
    color: var(--orca-accent, #818cf8);
  }
  .nav-item-icon {
    display: flex; align-items: center; justify-content: center;
    color: var(--orca-muted-foreground, #71717a); flex-shrink: 0;
  }
  .nav-item:hover .nav-item-icon {
    color: var(--orca-foreground, #e4e4e7);
  }
  .nav-item-content {
    display: flex; align-items: baseline; gap: 6px; min-width: 0; flex: 1;
    overflow: hidden;
  }
  .nav-item-title {
    font-size: 12px; font-weight: 400; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    flex-shrink: 0;
  }
  .nav-item-path {
    font-size: 11px; color: var(--orca-muted-foreground, #71717a);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    flex: 1; min-width: 0;
  }
  .divider {
    height: 1px; background: var(--orca-border, rgba(128,128,128,0.15));
    margin: 8px 14px;
  }
  .clear-row {
    color: var(--orca-muted-foreground, #71717a);
    font-size: 11.5px;
  }
  .clear-row:hover {
    color: var(--orca-foreground, #e4e4e7);
  }
  .empty-state {
    padding: 8px 14px; color: var(--orca-muted-foreground, #71717a);
    font-size: 11px; font-style: italic;
  }
`
document.head.appendChild(style)

const root = document.createElement('div')
root.className = 'sidebar-container'
document.body.appendChild(root)

let currentFiles: RecentFileItem[] = []
let activeTemplateId: string | null = null

function render() {
  root.innerHTML = `
    <div class="sidebar-header">
      <span>PEN.DEV: RECENT FILES</span>
      <button class="header-btn" id="btn-clear-header" title="Clear Recent Files">
        ${ICONS.clear}
      </button>
    </div>

    <div class="nav-item" id="btn-new-file">
      <span class="nav-item-icon">${ICONS.plus}</span>
      <div class="nav-item-content">
        <span class="nav-item-title">New .pen file</span>
      </div>
    </div>

    <div id="recent-files-list">
      ${
        currentFiles.length === 0
          ? '<div class="empty-state">No recent files</div>'
          : currentFiles
              .map(
                (f) => `
          <div class="nav-item file-item" data-path="${escapeHtml(f.path)}">
            <span class="nav-item-icon">${ICONS.pen}</span>
            <div class="nav-item-content">
              <span class="nav-item-title">${escapeHtml(f.name)}</span>
              <span class="nav-item-path">${escapeHtml(f.displayPath)}</span>
            </div>
          </div>
        `
              )
              .join('')
      }
    </div>

    ${
      currentFiles.length > 0
        ? `
      <div class="nav-item clear-row" id="btn-clear-recent">
        <span class="nav-item-icon">${ICONS.clear}</span>
        <div class="nav-item-content">
          <span class="nav-item-title">Clear Recent Files</span>
        </div>
      </div>
    `
        : ''
    }

    <div class="divider"></div>

    <div id="templates-list">
      ${TEMPLATES.map(
        (t) => `
        <div class="nav-item template-item ${activeTemplateId === t.id ? 'active' : ''}" data-template="${t.id}">
          <span class="nav-item-icon">${ICONS.palette}</span>
          <div class="nav-item-content">
            <span class="nav-item-title">${t.label}</span>
          </div>
        </div>
      `
      ).join('')}
    </div>
  `

  // Event handlers
  root.querySelector('#btn-new-file')?.addEventListener('click', () => {
    void handleNewFile()
  })

  root.querySelector('#btn-clear-header')?.addEventListener('click', () => {
    void handleClearRecent()
  })

  root.querySelector('#btn-clear-recent')?.addEventListener('click', () => {
    void handleClearRecent()
  })

  root.querySelectorAll('.file-item').forEach((el) => {
    el.addEventListener('click', () => {
      const path = (el as HTMLElement).dataset.path
      if (path) void handleOpenFile(path)
    })
  })

  root.querySelectorAll('.template-item').forEach((el) => {
    el.addEventListener('click', () => {
      const templateId = (el as HTMLElement).dataset.template
      if (templateId) void handleOpenTemplate(templateId)
    })
  })
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

declare const orca: {
  plugin: {
    request: (name: string, input?: unknown) => Promise<unknown>
    on: (event: string, handler: (payload: unknown) => void) => { dispose: () => void }
  }
}

async function loadRecentFiles() {
  try {
    const res = (await orca.plugin.request('pen.getRecentFiles')) as { files: RecentFileItem[] }
    if (res?.files) {
      currentFiles = res.files
      render()
    }
  } catch (err) {
    console.error('Failed to load recent files:', err)
  }
}

async function handleOpenFile(path: string) {
  try {
    await orca.plugin.request('pen.openFile', { path })
    await loadRecentFiles()
  } catch (err) {
    console.error('Failed to open file:', err)
  }
}

async function handleOpenTemplate(templateId: string) {
  activeTemplateId = templateId
  render()
  try {
    await orca.plugin.request('pen.openTemplate', { templateId })
    await loadRecentFiles()
  } catch (err) {
    console.error('Failed to open template:', err)
  }
}

async function handleNewFile() {
  try {
    await orca.plugin.request('pen.newFile')
    await loadRecentFiles()
  } catch (err) {
    console.error('Failed to create new file:', err)
  }
}

async function handleClearRecent() {
  try {
    await orca.plugin.request('pen.clearRecentFiles')
    currentFiles = []
    render()
  } catch (err) {
    console.error('Failed to clear recent files:', err)
  }
}

// Initial load and listeners
render()
void loadRecentFiles()

try {
  orca.plugin.on('pen.recentFilesChanged', () => {
    void loadRecentFiles()
  })
} catch {}

window.addEventListener('focus', () => {
  void loadRecentFiles()
})
