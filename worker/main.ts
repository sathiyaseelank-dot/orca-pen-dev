import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { createChatManager } from './chat'

export interface ModelOption {
  id: string
  label: string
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
    `You are designing a UI page in the .pen v2.25 JSON file at: ${filePath}`,
    `IMPORTANT: Edit ${filePath} directly using your file edit/write tool (e.g. write_to_file or replace_file_content). Do NOT call read_skill, do NOT read ~/.gemini/config/plugins/pen-dev, and do NOT use pen.dev MCP tools, and do NOT run shell commands.`,
    `Read ${filePath} first, then write the complete updated valid JSON back to ${filePath}.`,
    '',
    '.pen v2.25 schema rules:',
    '- Root: { "version": "2.25", "children": [ ... ] }',
    '- Node types: "frame", "text", "rectangle", "ellipse", "icon", "note", "path", "group".',
    '- Every node must have unique string "id", "type", and human-readable "name".',
    '- Frames support flexbox: "layout": "vertical" | "horizontal" | "none", "gap", "padding" (number or [v,h] or [t,r,b,l]), "justifyContent": "start"|"center"|"end"|"space_between"|"space_around", "alignItems": "start"|"center"|"end", "clip": true, "cornerRadius", "fill", "stroke", "strokeWidth".',
    '- Width/height can be pixel numbers, "fill_container", or "fit_content".',
    '- Text nodes MUST set "fill" (hex color) to be visible, plus "content", "fontFamily": "Inter", "fontSize", "fontWeight", and "textGrowth": "auto" | "fixed-width".',
    '- Icon nodes use "library": "lucide", "icon": "arrow-right"|"mail"|"lock"|"eye"|"check"|"search"|"user"|"star"|"menu", "width": 16, "height": 16, "fill": "#...".',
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
  orca.panels.handle('pen.chatSend', async (raw) => chat.send(raw as Parameters<typeof chat.send>[0]))
  orca.panels.handle('pen.chatCancel', async (raw) => chat.cancel((raw as { docKey: string }).docKey))
  orca.panels.handle('pen.chatClear', async (raw) => chat.clear((raw as { docKey: string }).docKey))
  orca.panels.handle('pen.chatAckDoc', async (raw) => {
    const r = raw as { docKey: string; turnId: string }
    return chat.ackDoc(r.docKey, r.turnId)
  })
}
