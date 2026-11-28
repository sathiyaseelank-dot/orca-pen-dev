import { spawn } from 'node:child_process'
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

interface GenerateInput {
  prompt: string
  agentId: string
  provider: string
  model: string
  documentJson: string
}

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
  agy: [
    { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)' },
    { id: 'gemini-4-hydrogen-xhigh', label: 'Gemini 4 Hydrogen (XHigh)' },
    { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)' },
    { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)' },
    { id: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)' },
    { id: 'gemini-3.8-flash-medium', label: 'Gemini 3.8 Flash (Medium)' },
    { id: 'gemini-3.8-flash-low', label: 'Gemini 3.8 Flash (Low)' },
    { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6 (Thinking)' },
    { id: 'claude-opus-4-6-thinking', label: 'Claude Opus 4.6 (Thinking)' },
    { id: 'gpt-oss-120b-medium', label: 'GPT-OSS 120B (Medium)' }
  ],
  claude: [
    { id: 'claude-opus-5-5', label: 'claude-opus-5-5 (default)' },
    { id: 'claude-sonnet-5-5', label: 'claude-sonnet-5-5' },
    { id: 'claude-opus-4-7', label: 'claude-opus-4-7' },
    { id: 'claude-sonnet-4-6', label: 'claude-sonnet-4-6' },
    { id: 'claude-haiku-5-5', label: 'claude-haiku-5-5' },
    { id: 'claude-fable-5-2', label: 'claude-fable-5-2' }
  ],
  codex: [
    { id: 'gpt-6.1-terra', label: 'gpt-6.1-terra (default)' },
    { id: 'gpt-6.2-astra', label: 'gpt-6.2-astra' },
    { id: 'gpt-6.1-sol', label: 'gpt-6.1-sol' },
    { id: 'gpt-5.5', label: 'gpt-5.5' }
  ],
  gemini: [
    { id: 'gemini-3.5-pro', label: 'gemini-3.5-pro' },
    { id: 'gemini-3.5-flash', label: 'gemini-3.5-flash' }
  ],
  copilot: [
    { id: 'claude-sonnet-4.5', label: 'claude-sonnet-4.5' },
    { id: 'gpt-5', label: 'gpt-5' },
    { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' }
  ],
  opencode: [
    { id: 'anthropic/claude-sonnet-4.5', label: 'anthropic/claude-sonnet-4.5' },
    { id: 'openai/gpt-5', label: 'openai/gpt-5' }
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
  // Also check Orca's managed agent runtimes: ~/.config/orca/agent-runtimes/<bin>/<version>/<bin>
  const runtimeDir = join(HOME, '.config/orca/agent-runtimes', bin)
  try {
    const versions = (await readdir(runtimeDir)).sort().reverse()
    for (const ver of versions) {
      const full = join(runtimeDir, ver, bin)
      try {
        await access(full, constants.X_OK)
        return full
      } catch {}
    }
  } catch {}
  return null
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

function stripAnsi(s: string): string {
  return s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n')
}

function buildPenDesignPrompt(filePath: string, userPrompt: string): string {
  return [
    `You are designing a UI page in the .pen v2.25 JSON file at: ${filePath}`,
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

  orca.panels.handle('pen.listModels', async (rawInput) => {
    const input = rawInput as { agentId?: string; provider?: string }
    const agentId = input?.agentId || input?.provider || 'claude'

    if (agentId === 'agy') {
      const bin = (await findBinary('agy')) ?? 'agy'
      const res = await runCmd(bin, ['models'])
      const clean = stripAnsi(res.stdout)
      const models: ModelOption[] = []
      for (const line of clean.split('\n')) {
        const m = line.trim().match(/^([a-zA-Z0-9._-]+)\s+(.+)$/)
        if (m) models.push({ id: m[1], label: m[2].trim() })
      }
      return { models, ...(res.code !== 0 && models.length === 0 ? { error: res.stderr.trim() } : {}) }
    }

    if (agentId === 'opencode' || agentId === 'kilo') {
      const bin = (await findBinary(agentId)) ?? agentId
      const res = await runCmd(bin, ['models'])
      const models: ModelOption[] = []
      for (const line of stripAnsi(res.stdout).split('\n')) {
        const trimmed = line.trim()
        if (trimmed && !trimmed.startsWith('Available') && /^[a-zA-Z0-9._:/~-]+$/.test(trimmed)) {
          models.push({ id: trimmed, label: trimmed })
        }
      }
      return { models, ...(res.code !== 0 && models.length === 0 ? { error: (res.stderr || res.stdout).trim() } : {}) }
    }

    if (agentId === 'claude' || agentId === 'codex' || agentId === 'gemini') {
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
      return { models, ...(models.length === 0 ? { error: (res.stderr || res.stdout).trim() } : {}) }
    }

    return { models: FALLBACK_MODELS[agentId] ?? [] }
  })

  orca.panels.handle('pen.generate', async (rawInput) => {
    const input = rawInput as GenerateInput
    if (!input?.prompt?.trim()) {
      return { ok: false, error: 'Prompt is empty' }
    }

    const dir = await mkdtemp(join(tmpdir(), 'orca-pen-'))
    const filePath = join(dir, 'design.pen')
    try {
      await writeFile(filePath, input.documentJson || '{"version":"2.25","children":[]}', 'utf8')

      if (input.agentId === 'agy') {
        const bin = (await findBinary('agy')) ?? 'agy'
        const agyPrompt = buildPenDesignPrompt(filePath, input.prompt)
        const args = ['--dangerously-skip-permissions', '--model', input.model || 'gemini-4-hydrogen-medium', '--print', agyPrompt]
        const res = await runCmd(bin, args)
        if (res.code !== 0) {
          return { ok: false, error: (res.stderr || res.stdout || `agy exited with code ${res.code}`).trim().slice(0, 600) }
        }
      } else if (input.agentId === 'opencode') {
        const bin = (await findBinary('opencode')) ?? 'opencode'
        const msg = buildPenDesignPrompt(filePath, input.prompt)
        const args = ['run', '--auto', ...(input.model ? ['-m', input.model] : []), msg]
        const res = await runCmd(bin, args)
        if (res.code !== 0) {
          return { ok: false, error: (res.stderr || res.stdout || `opencode exited with code ${res.code}`).trim().slice(0, 600) }
        }
      } else if (input.agentId === 'kilo') {
        const bin = (await findBinary('kilo')) ?? 'kilo'
        const msg = buildPenDesignPrompt(filePath, input.prompt)
        const args = ['run', ...(input.model ? ['-m', input.model] : []), msg]
        const res = await runCmd(bin, args)
        if (res.code !== 0) {
          return { ok: false, error: (res.stderr || res.stdout || `kilo exited with code ${res.code}`).trim().slice(0, 600) }
        }
      } else if (input.agentId === 'copilot') {
        const bin = (await findBinary('copilot')) ?? 'copilot'
        const msg = buildPenDesignPrompt(filePath, input.prompt)
        const args = ['-p', msg, '--no-ask-user', ...(input.model ? ['--model', input.model] : [])]
        const res = await runCmd(bin, args)
        if (res.code !== 0) {
          return { ok: false, error: (res.stderr || res.stdout || `copilot exited with code ${res.code}`).trim().slice(0, 600) }
        }
      } else {
        const args = ['--in', filePath, '--out', filePath, '--prompt', input.prompt]
        if (input.model) args.push('--model', input.model)
        else if (input.provider) args.push('--agent', input.provider)
        const res = await runCmd('pen', args)
        if (res.code !== 0) {
          return { ok: false, error: (res.stderr || res.stdout || `pen exited with code ${res.code}`).trim().slice(0, 600) }
        }
      }

      const updated = await readFile(filePath, 'utf8')
      return { ok: true, documentJson: updated }
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })
}
