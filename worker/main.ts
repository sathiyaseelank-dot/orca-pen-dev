import { spawn } from 'node:child_process'
import { access, copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { constants, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import type { OrcaWorkerApi } from 'orca/worker'
import { createChatManager } from './chat'

export interface ModelOption {
  id: string
  label: string
}

export interface RecentFileItem {
  name: string
  path: string
  displayPath: string
  mtime: number
}

const HOME = homedir()
const SEARCH_PATH = [
  join(HOME, '.local/bin'),
  join(HOME, '.npm-global/bin'),
  join(HOME, '.opencode/bin'),
  join(HOME, '.cargo/bin'),
  '/usr/local/bin',
  '/usr/bin',
  '/bin',
  process.env.PATH ?? ''
]
  .filter(Boolean)
  .join(':')

let clearedRecentTimestamp = 0
const customRecentFiles = new Map<string, number>()

function getTemplatesDir(): string {
  try {
    const here = dirname(fileURLToPath(import.meta.url))
    const candidates = [
      resolve(here, '../templates'),
      join(HOME, 'hermes-workspace/orca-pen-dev/templates'),
      join(process.cwd(), 'templates'),
      join(process.cwd(), 'orca-pen-dev/templates')
    ]
    for (const c of candidates) {
      if (existsSync(c)) return c
    }
  } catch {}
  return join(HOME, 'hermes-workspace/orca-pen-dev/templates')
}

async function getRecentFilesList(workspacePath?: string): Promise<RecentFileItem[]> {
  const items: RecentFileItem[] = []
  const seenPaths = new Set<string>()

  // 1. ~/.pencil/documents/*/*.pen
  const pencilDocsDir = join(HOME, '.pencil/documents')
  try {
    if (existsSync(pencilDocsDir)) {
      const dirs = await readdir(pencilDocsDir)
      for (const d of dirs) {
        const sub = join(pencilDocsDir, d)
        try {
          const files = await readdir(sub)
          for (const f of files) {
            if (f.endsWith('.pen')) {
              const fullPath = join(sub, f)
              const st = await stat(fullPath)
              if (st.mtimeMs > clearedRecentTimestamp) {
                seenPaths.add(fullPath)
                items.push({
                  name: f,
                  path: fullPath,
                  displayPath: `.../documents/${d.slice(0, 11)}...`,
                  mtime: st.mtimeMs
                })
              }
            }
          }
        } catch {}
      }
    }
  } catch {}

  // 2. Workspace *.pen files
  if (workspacePath && existsSync(workspacePath)) {
    try {
      const wsFiles = await readdir(workspacePath)
      for (const f of wsFiles) {
        if (f.endsWith('.pen')) {
          const fullPath = join(workspacePath, f)
          if (!seenPaths.has(fullPath)) {
            try {
              const st = await stat(fullPath)
              if (st.mtimeMs > clearedRecentTimestamp) {
                seenPaths.add(fullPath)
                items.push({
                  name: f,
                  path: fullPath,
                  displayPath: `./${f}`,
                  mtime: st.mtimeMs
                })
              }
            } catch {}
          }
        }
      }
    } catch {}
  }

  // 3. Custom recorded files
  for (const [p, mtime] of customRecentFiles.entries()) {
    if (!seenPaths.has(p) && mtime > clearedRecentTimestamp && existsSync(p)) {
      items.push({
        name: basename(p),
        path: p,
        displayPath: p.startsWith(HOME) ? p.replace(HOME, '~') : p,
        mtime
      })
    }
  }

  items.sort((a, b) => b.mtime - a.mtime)
  return items.slice(0, 30)
}

const CLI_AGENTS = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', penAgent: 'claude' },
  { id: 'codex', label: 'OpenAI Codex', bin: 'codex', penAgent: 'codex' },
  { id: 'agy', label: 'Antigravity', bin: 'agy', penAgent: 'agy' },
  { id: 'copilot', label: 'GitHub Copilot', bin: 'copilot', penAgent: 'copilot' },
  { id: 'kilo', label: 'Kilocode', bin: 'kilo', penAgent: 'openrouter' },
  { id: 'opencode', label: 'OpenCode', bin: 'opencode', penAgent: 'openrouter' },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', penAgent: 'google' },
  { id: 'cursor', label: 'Cursor', bin: 'cursor-agent', penAgent: 'cursor' }
]

const FALLBACK_MODELS: Record<string, ModelOption[]> = {
  copilot: [
    { id: 'claude-sonnet-4.5', label: 'claude-sonnet-4.5' },
    { id: 'gpt-5.2', label: 'gpt-5.2' },
    { id: 'gpt-5', label: 'gpt-5' },
    { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' }
  ],
  cursor: [
    { id: 'claude-4-sonnet', label: 'claude-4-sonnet' },
    { id: 'gpt-5', label: 'gpt-5' }
  ]
}

async function findBinary(bin: string): Promise<string | null> {
  for (const dir of SEARCH_PATH.split(':')) {
    if (!dir) continue
    const full = join(dir, bin)
    try {
      await access(full, constants.X_OK)
      return full
    } catch {}
  }
  const runtimeDir = join(HOME, '.config/orca/agent-runtimes', bin)
  try {
    const versions = (await import('node:fs/promises')).readdir(runtimeDir)
    for (const ver of (await versions).sort().reverse()) {
      const full = join(runtimeDir, ver, bin)
      try {
        await access(full, constants.X_OK)
        return full
      } catch {}
    }
  } catch {}
  return null
}

function stripAnsi(s: string): string {
  return s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n')
}

function runCmd(bin: string, args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { env: { ...process.env, PATH: SEARCH_PATH } })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => {
      stdout += String(d)
    })
    child.stderr.on('data', (d) => {
      stderr += String(d)
    })
    child.on('error', (err) => {
      resolve({ code: 1, stdout, stderr: err.message })
    })
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr })
    })
  })
}

function buildPenDesignPrompt(filePath: string, userPrompt: string): string {
  return [
    `You are designing/editing a UI page in the .pen v2.25 design file at: ${filePath}`,
    `You have dedicated surgical MCP tools from the "pen-dev" server:`,
    `- get_document_outline: view lightweight hierarchy of screens and node IDs without loading huge JSON`,
    `- get_node: get details of a specific element by ID`,
    `- find_nodes: search elements by name, type, or text`,
    `- insert_element: surgically insert new elements (button, text, frame, input) into an existing container`,
    `- patch_node: update properties (fill, content, width, height, cornerRadius, gap, padding) in-place without touching siblings`,
    `- replace_element: replace a component or subtree`,
    `- delete_element: safely delete a node by ID`,
    `- move_element: move or reorder a node`,
    '',
    'PREFER using the surgical pen-dev MCP tools to make precise, non-destructive changes.',
    'CRITICAL PRESERVATION & EDITING RULES:',
    '- DO NOT ERASE OR DROP EXISTING SCREENS. The file may contain existing screens (e.g. Login Screen, Home Screen, etc.). Keep every existing top-level screen and frame.',
    '- When the user asks to add or change an element on an existing screen, locate that screen inside "children", and insert or update the element inside it while keeping ALL OTHER sibling elements and screens intact.',
    '- NEVER overwrite the root "children" array with just the single new element or partial snippet. The root "children" must retain all screens.',
    '',
    '.pen v2.25 schema rules:',
    '- Root: { "version": "2.25", "children": [ ... ] }',
    '- Node types: "frame", "text", "rectangle", "ellipse", "icon", "note", "path", "group".',
    '- Every node must have unique string "id", "type", and human-readable "name".',
    '- Frames support flexbox: "layout": "vertical" | "horizontal" | "none", "gap", "padding" (number or [v,h] or [t,r,b,l]), "justifyContent": "start"|"center"|"end"|"space_between"|"space_around", "alignItems": "start"|"center"|"end", "clip": true, "cornerRadius", "fill", "stroke", "strokeWidth".',
    '- Width/height can be pixel numbers, "fill_container", or "fit_content".',
    '- Text nodes MUST set "fill" (hex color) to be visible, plus "content", "fontFamily": "Inter", "fontSize", "fontWeight", and "textGrowth": "auto" | "fixed-width".',
    '- Icon nodes use "library": "lucide", "icon": "arrow-right"|"mail"|"lock"|"eye"|"check"|"search"|"user"|"star"|"menu", "width": 16, "height": 16, "fill": "#...".',
    '- Images & Graphics: Plugin frames have no network access (external URLs like unsplash.com are blocked by CSP). For visual styling and imagery, use rich CSS gradients (linear-gradient, mesh), decorative shapes/frames, Lucide icons, or inline SVG data URIs ("data:image/svg+xml,...") rather than external http/https URLs.',
    '- Top-level screen frames should be placed at x/y (e.g. x: 0, y: 0, width: 1440, height: 900 for web or width: 390, height: 844 for mobile).',
    '',
    `Design request: ${userPrompt}`
  ].join('\n')
}

export default function activate(orca: OrcaWorkerApi) {
  orca.panels.handle('pen.listAgents', async () => {
    const agents = await Promise.all(
      CLI_AGENTS.map(async (a) => {
        const path = await findBinary(a.bin)
        return { ...a, installed: Boolean(path), path }
      })
    )
    return { agents }
  })

  orca.panels.handle('pen.launchTerminalAgent', async (rawInput) => {
    const input = rawInput as { agent: string; prompt: string }
    const ctx = await orca.host.call('workspace.readContext')
    if (!ctx?.workspaceId) {
      return { ok: false, error: 'No active Orca workspace found' }
    }
    const res = await orca.host.call('agent.launch', {
      workspaceId: ctx.workspaceId,
      agent: input.agent,
      prompt: input.prompt
    })
    return { ok: true, terminalId: res.terminalId }
  })

  const cachedModels = new Map<string, ModelOption[]>()

  orca.panels.handle('pen.listModels', async (rawInput) => {
    const input = rawInput as { agentId?: string; provider?: string; force?: boolean }
    const agentId = input?.agentId || input?.provider || 'claude'
    if (!input?.force && cachedModels.has(agentId)) {
      return { models: cachedModels.get(agentId)! }
    }

    let result: { models: ModelOption[]; error?: string }

    if (agentId === 'agy') {
      const bin = (await findBinary('agy')) ?? 'agy'
      const res = await runCmd(bin, ['models'])
      const clean = stripAnsi(res.stdout)
      const models: ModelOption[] = []
      for (const line of clean.split('\n')) {
        const m = line.trim().match(/^([a-zA-Z0-9._-]+)\s+(.+)$/)
        if (m) models.push({ id: m[1], label: m[2].trim() })
      }
      result = { models, ...(res.code !== 0 && models.length === 0 ? { error: res.stderr.trim() } : {}) }
    } else if (agentId === 'opencode' || agentId === 'kilo') {
      const bin = (await findBinary(agentId)) ?? agentId
      const res = await runCmd(bin, ['models'])
      const models: ModelOption[] = []
      for (const line of stripAnsi(res.stdout).split('\n')) {
        const trimmed = line.trim()
        if (trimmed && !trimmed.startsWith('Available') && /^[a-zA-Z0-9._:/~-]+$/.test(trimmed)) {
          models.push({ id: trimmed, label: trimmed })
        }
      }
      result = { models, ...(res.code !== 0 && models.length === 0 ? { error: (res.stderr || res.stdout).trim() } : {}) }
    } else if (agentId === 'claude' || agentId === 'codex' || agentId === 'gemini') {
      const penAgent = agentId === 'gemini' ? 'google' : agentId
      const res = await runCmd('pen', ['--list-models', '--agent', penAgent])
      const models: ModelOption[] = []
      if (res.code === 0) {
        for (const line of res.stdout.split('\n')) {
          const m = line.match(/^\s{2}([a-zA-Z0-9._-]+)(?:\s+(.*))?$/)
          if (m) {
            const desc = m[2]?.trim()
            models.push({ id: m[1], label: desc && desc.includes('default') ? `${m[1]} (default)` : m[1] })
          }
        }
      }
      result = { models, ...(models.length === 0 ? { error: (res.stderr || res.stdout).trim() } : {}) }
    } else {
      result = { models: FALLBACK_MODELS[agentId] ?? [] }
    }

    if (result.models.length > 0) {
      cachedModels.set(agentId, result.models)
    }
    return result
  })

  const chat = createChatManager({
    post: (event, payload) => orca.panels.post(event, payload),
    findBinary,
    searchPath: SEARCH_PATH,
    buildPrompt: buildPenDesignPrompt
  })
  orca.panels.handle('pen.chatState', async (raw) => chat.state((raw as { docKey: string }).docKey))
  orca.panels.handle('pen.chatUploadChunk', async (raw) =>
    chat.uploadChunk(raw as { uploadId: string; index: number; total: number; chunk: string })
  )
  orca.panels.handle('pen.chatSend', async (raw) => chat.send(raw as Parameters<typeof chat.send>[0]))
  orca.panels.handle('pen.chatCancel', async (raw) => chat.cancel((raw as { docKey: string }).docKey))
  orca.panels.handle('pen.chatClear', async (raw) => chat.clear((raw as { docKey: string }).docKey))
  orca.panels.handle('pen.chatPermission', async (raw) => {
    const p = raw as { turnId: string; itemId: string; decision: 'allow_once' | 'reject_once' }
    return chat.resolvePermission(p.turnId, p.itemId, p.decision)
  })
  orca.panels.handle('pen.chatAckDoc', async (raw) => {
    const r = raw as { docKey: string; turnId: string }
    return chat.ackDoc(r.docKey, r.turnId)
  })

  const getActiveWorkspace = async (): Promise<{ workspaceId: string; path?: string } | null> => {
    try {
      const ctx = (await orca.host.call('workspace.readContext', {})) as { workspaceId?: string }
      const wsList = (await orca.host.call('workspace.list', {})) as {
        workspaces?: Array<{ id: string; path: string }>
      }
      if (ctx?.workspaceId) {
        const ws = wsList?.workspaces?.find((w) => w.id === ctx.workspaceId)
        return { workspaceId: ctx.workspaceId, path: ws?.path }
      }
      if (wsList?.workspaces?.[0]) {
        return { workspaceId: wsList.workspaces[0].id, path: wsList.workspaces[0].path }
      }
    } catch {}
    return null
  }

  orca.panels.handle('pen.getRecentFiles', async () => {
    const ws = await getActiveWorkspace()
    const files = await getRecentFilesList(ws?.path)
    return { files }
  })

  orca.panels.handle('pen.clearRecentFiles', async () => {
    clearedRecentTimestamp = Date.now()
    customRecentFiles.clear()
    orca.panels.post('pen.recentFilesChanged', {})
    return { ok: true }
  })

  orca.panels.handle('pen.recordRecentFile', async (raw) => {
    const { path } = ((raw as { path?: string }) ?? {})
    if (path) {
      customRecentFiles.set(path, Date.now())
      orca.panels.post('pen.recentFilesChanged', {})
    }
    return { ok: true }
  })

  orca.panels.handle('pen.openFile', async (raw) => {
    const { path } = raw as { path: string }
    const ws = await getActiveWorkspace()
    if (!ws) return { ok: false, error: 'No active workspace' }

    let targetPath = path
    if (ws.path && targetPath.startsWith(ws.path)) {
      targetPath = relative(ws.path, targetPath)
    }
    try {
      await orca.host.call('editor.open', {
        workspaceId: ws.workspaceId,
        path: targetPath
      })
    } catch (e) {
      // Fallback: if relative or absolute failed, try direct path
      await orca.host.call('editor.open', {
        workspaceId: ws.workspaceId,
        path
      })
    }
    customRecentFiles.set(path, Date.now())
    orca.panels.post('pen.recentFilesChanged', {})
    return { ok: true }
  })

  orca.panels.handle('pen.openTemplate', async (raw) => {
    const { templateId } = raw as { templateId: string }
    const ws = await getActiveWorkspace()
    if (!ws) return { ok: false, error: 'No active workspace' }

    const templatesDir = getTemplatesDir()
    const templateFileName = `pencil-${templateId}.pen`
    const srcFile = join(templatesDir, templateFileName)

    const destDir = ws.path ?? join(HOME, '.pencil/documents', randomUUID())
    await mkdir(destDir, { recursive: true })
    const destFile = join(destDir, templateFileName)

    if (existsSync(srcFile)) {
      await copyFile(srcFile, destFile)
    } else {
      await writeFile(destFile, JSON.stringify({ version: '2.25', children: [] }, null, 2), 'utf8')
    }

    try {
      const docUuid = randomUUID()
      const pDocDir = join(HOME, '.pencil/documents', docUuid)
      await mkdir(pDocDir, { recursive: true })
      await copyFile(destFile, join(pDocDir, templateFileName))
    } catch {}

    const openPath = ws.path ? templateFileName : destFile
    await orca.host.call('editor.open', {
      workspaceId: ws.workspaceId,
      path: openPath
    })

    customRecentFiles.set(destFile, Date.now())
    orca.panels.post('pen.recentFilesChanged', {})
    return { ok: true, path: destFile }
  })

  orca.panels.handle('pen.newFile', async () => {
    const ws = await getActiveWorkspace()
    if (!ws) return { ok: false, error: 'No active workspace' }

    const templatesDir = getTemplatesDir()
    const emptyFile = join(templatesDir, 'empty.pen')

    const destDir = ws.path ?? join(HOME, '.pencil/documents', randomUUID())
    await mkdir(destDir, { recursive: true })

    let fileName = 'untitled.pen'
    let counter = 1
    while (existsSync(join(destDir, fileName))) {
      fileName = `untitled-${counter}.pen`
      counter++
    }
    const destFile = join(destDir, fileName)

    if (existsSync(emptyFile)) {
      await copyFile(emptyFile, destFile)
    } else {
      await writeFile(destFile, JSON.stringify({ version: '2.25', children: [] }, null, 2), 'utf8')
    }

    try {
      const docUuid = randomUUID()
      const pDocDir = join(HOME, '.pencil/documents', docUuid)
      await mkdir(pDocDir, { recursive: true })
      await copyFile(destFile, join(pDocDir, fileName))
    } catch {}

    const openPath = ws.path ? fileName : destFile
    await orca.host.call('editor.open', {
      workspaceId: ws.workspaceId,
      path: openPath
    })

    customRecentFiles.set(destFile, Date.now())
    orca.panels.post('pen.recentFilesChanged', {})
    return { ok: true, path: destFile }
  })
}
