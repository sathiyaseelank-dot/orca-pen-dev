import { spawn } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

interface GenerateInput {
  prompt: string
  provider: string
  model: string
  documentJson: string
}

const SEARCH_PATH = `/home/inkyank-01/.local/bin:/home/inkyank-01/.npm-global/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH ?? ''}`

const CLI_AGENTS = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', penAgent: 'claude' },
  { id: 'codex', label: 'OpenAI Codex', bin: 'codex', penAgent: 'codex' },
  { id: 'agy', label: 'Antigravity (agy)', bin: 'agy', penAgent: 'claude' },
  { id: 'copilot', label: 'GitHub Copilot', bin: 'copilot', penAgent: 'codex' },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', penAgent: 'google' },
  { id: 'opencode', label: 'OpenCode', bin: 'opencode', penAgent: 'openrouter' },
  { id: 'cursor', label: 'Cursor Agent', bin: 'cursor', penAgent: 'claude' }
]

async function findBinary(bin: string): Promise<string | null> {
  for (const dir of SEARCH_PATH.split(':')) {
    if (!dir) continue
    const full = join(dir, bin)
    try {
      await access(full, constants.X_OK)
      return full
    } catch {}
  }
  return null
}

function runPenCli(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn('pen', args, { env: { ...process.env, PATH: SEARCH_PATH } })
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

  orca.panels.handle('pen.generate', async (rawInput) => {
    const input = rawInput as GenerateInput
    if (!input?.prompt?.trim()) {
      return { ok: false, error: 'Prompt is empty' }
    }

    const dir = await mkdtemp(join(tmpdir(), 'orca-pen-'))
    const filePath = join(dir, 'design.pen')
    try {
      await writeFile(filePath, input.documentJson || '{"version":"2.25","children":[]}', 'utf8')
      const args = ['--in', filePath, '--out', filePath, '--prompt', input.prompt]
      if (input.model) {
        args.push('--model', input.model)
      } else if (input.provider) {
        args.push('--agent', input.provider)
      }
      const res = await runPenCli(args)
      if (res.code !== 0) {
        return {
          ok: false,
          error: (res.stderr || res.stdout || `pen exited with code ${res.code}`).trim().slice(0, 600)
        }
      }
      const updated = await readFile(filePath, 'utf8')
      return { ok: true, documentJson: updated }
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })

  orca.panels.handle('pen.listModels', async (rawInput) => {
    const provider = (rawInput as { provider?: string })?.provider || 'claude'
    const res = await runPenCli(['--list-models', '--agent', provider])
    if (res.code !== 0) {
      return { models: [], error: (res.stderr || res.stdout).trim() }
    }
    const models: string[] = []
    for (const line of res.stdout.split('\n')) {
      const m = line.match(/^\s{2}([a-zA-Z0-9._-]+)\b/)
      if (m) models.push(m[1])
    }
    return { models }
  })
}
