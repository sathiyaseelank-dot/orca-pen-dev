import { spawn, type ChildProcess } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

interface GenerateInput {
  docKey: string
  prompt: string
  agentId: string
  provider: string
  model: string
  documentJson: string
}

export interface JobActivity {
  kind: 'tool' | 'reasoning' | 'command' | 'edit' | 'info'
  label: string
  detail?: string
}

interface JobRecord {
  jobId: string
  docKey: string
  status: 'running' | 'done' | 'error'
  startedAt: number
  logs: string[]
  activities: JobActivity[]
  documentJson?: string
  summary?: string
  error?: string
  child?: ChildProcess
}

const jobsById = new Map<string, JobRecord>()
const latestJobByDoc = new Map<string, string>()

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

const activeJobs = jobsById // alias kept minimal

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
    `IMPORTANT: Edit ${filePath} directly using your file edit/write tool (e.g. write_to_file or replace_file_content). Do NOT call read_skill, do NOT read ~/.gemini/config/plugins/pen-dev, and do NOT use pen.dev MCP tools.`,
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

function preserveFileToken(rawJson: string, fileToken?: string): string {
  if (!fileToken) return rawJson
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>
    if (parsed && typeof parsed === 'object' && !parsed.fileToken) {
      parsed.fileToken = fileToken
      return JSON.stringify(parsed, null, 2)
    }
  } catch {}
  return rawJson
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

  orca.panels.handle('pen.getJobState', async (rawInput) => {
    const input = rawInput as { docKey?: string; jobId?: string | null }
    const job =
      (input?.jobId ? jobsById.get(input.jobId) : undefined) ??
      (input?.docKey && latestJobByDoc.get(input.docKey) ? jobsById.get(latestJobByDoc.get(input.docKey)!) : undefined)
    if (!job) return { job: null }
    return {
      job: {
        jobId: job.jobId,
        status: job.status,
        startedAt: job.startedAt,
        logs: job.logs.slice(-30),
        activities: job.activities.slice(-60),
        documentJson: job.documentJson,
        summary: job.summary,
        error: job.error
      }
    }
  })

  orca.panels.handle('pen.cancelGenerate', async (rawInput) => {
    const jobId = (rawInput as { jobId?: string })?.jobId
    const job = jobId ? jobsById.get(jobId) : undefined
    if (job?.child) {
      job.child.kill('SIGTERM')
      job.status = 'error'
      job.error = 'Cancelled'
      return { cancelled: true }
    }
    return { cancelled: false }
  })

  orca.panels.handle('pen.startGenerate', async (rawInput) => {
    const input = rawInput as GenerateInput
    if (!input?.prompt?.trim()) {
      return { ok: false, error: 'Prompt is empty' }
    }

    const docKey = input.docKey || 'default'
    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const dir = await mkdtemp(join(tmpdir(), 'orca-pen-'))
    const filePath = join(dir, 'design.pen')
    const initialJson = input.documentJson || '{"version":"2.25","children":[]}'
    let initialFileToken: string | undefined
    try {
      const parsedInit = JSON.parse(initialJson) as { fileToken?: string }
      if (typeof parsedInit?.fileToken === 'string') initialFileToken = parsedInit.fileToken
    } catch {}
    await writeFile(filePath, initialJson, 'utf8')

    // Resolve command & args
    let bin = 'pen'
    let args: string[] = []
    if (input.agentId === 'agy') {
      bin = (await findBinary('agy')) ?? 'agy'
      args = [
        '--dangerously-skip-permissions',
        '--disable-slash-commands',
        '--add-dir',
        dir,
        '--model',
        input.model || 'gemini-4-hydrogen-medium',
        '--output-format',
        'stream-json',
        '--print',
        buildPenDesignPrompt(filePath, input.prompt)
      ]
    } else if (input.agentId === 'opencode') {
      bin = (await findBinary('opencode')) ?? 'opencode'
      args = ['run', '--auto', ...(input.model ? ['-m', input.model] : []), buildPenDesignPrompt(filePath, input.prompt)]
    } else if (input.agentId === 'kilo') {
      bin = (await findBinary('kilo')) ?? 'kilo'
      args = ['run', ...(input.model ? ['-m', input.model] : []), buildPenDesignPrompt(filePath, input.prompt)]
    } else if (input.agentId === 'copilot') {
      bin = (await findBinary('copilot')) ?? 'copilot'
      args = ['-p', buildPenDesignPrompt(filePath, input.prompt), '--no-ask-user', ...(input.model ? ['--model', input.model] : [])]
    } else {
      bin = (await findBinary('pen')) ?? 'pen'
      args = ['--in', filePath, '--out', filePath, '--verbose', '--prompt', input.prompt]
      if (input.model) args.push('--model', input.model)
      else if (input.provider) args.push('--agent', input.provider)
    }

    const record: JobRecord = {
      jobId,
      docKey,
      status: 'running',
      startedAt: Date.now(),
      logs: [`Starting ${input.agentId} (${input.model || 'default'})…`],
      activities: []
    }
    jobsById.set(jobId, record)
    latestJobByDoc.set(docKey, jobId)

    // Run asynchronously and stream progress + live file changes to the editor frame
    void (async () => {
      let lastContent = initialJson
      let lastOutput = ''
      let agyResponseText = ''
      let agyErrorText = ''
      let stdoutLineBuf = ''
      const stdoutChunks: string[] = []
      const child = spawn(bin, args, {
        cwd: dir,
        env: { ...process.env, PATH: SEARCH_PATH },
        stdio: ['ignore', 'pipe', 'pipe']
      })
      record.child = child

      const postProgress = (line: string, activity?: JobActivity) => {
        const clean = stripAnsi(line).trim()
        if (!clean) return
        lastOutput = clean
        record.logs.push(clean.slice(0, 240))
        if (record.logs.length > 40) record.logs.shift()
        if (activity) {
          record.activities.push(activity)
          if (record.activities.length > 60) record.activities.shift()
        }
        orca.panels.post('pen.jobProgress', { jobId, docKey, line: clean.slice(0, 240), activity })
      }

      const classifyTool = (toolName: string, params?: Record<string, unknown>): JobActivity => {
        if (toolName === 'run_command') {
          const cmd = typeof params?.CommandLine === 'string' ? params.CommandLine : ''
          return { kind: 'command', label: cmd ? cmd.slice(0, 90) : 'run_command' }
        }
        if (toolName === 'write_to_file' || toolName === 'replace_file_content' || toolName === 'multi_replace_file_content' || toolName === 'write_file') {
          const p = typeof params?.Path === 'string' ? params.Path : typeof params?.TargetFile === 'string' ? params.TargetFile : 'design.pen'
          return { kind: 'edit', label: toolName, detail: p.split('/').pop() || p }
        }
        const detail = typeof params?.Path === 'string' ? (params.Path.split('/').pop() || params.Path) : undefined
        return { kind: 'tool', label: toolName, ...(detail ? { detail } : {}) }
      }

      const handleAgyStreamLine = (line: string) => {
        const trimmed = line.trim()
        if (!trimmed) return
        if (!trimmed.startsWith('{')) {
          postProgress(trimmed, { kind: 'info', label: trimmed.slice(0, 120) })
          return
        }
        try {
          const ev = JSON.parse(trimmed) as {
            event?: string
            step_update?: {
              state?: string
              step_type?: string
              tool_name?: string
              tool_info?: { name?: string; parameters?: Record<string, unknown> }
            }
            result?: { status?: string; response?: string; error?: string }
          }
          if (ev.event === 'init') {
            postProgress(`Antigravity started (${input.model || 'default'})…`)
          } else if (ev.event === 'step_update' && ev.step_update) {
            const st = ev.step_update
            if (st.step_type === 'tool' && st.state === 'ACTIVE' && st.tool_name) {
              const act = classifyTool(st.tool_name, st.tool_info?.parameters)
              postProgress(`Antigravity: ${st.tool_name}…`, act)
            } else if (st.step_type === 'agent_response' && st.state === 'DONE') {
              postProgress('Antigravity: reasoning…', { kind: 'reasoning', label: 'Reasoning' })
            }
          } else if (ev.event === 'result' && ev.result) {
            if (ev.result.response) agyResponseText = ev.result.response
            if (ev.result.error) agyErrorText = ev.result.error
          }
        } catch {
          postProgress(trimmed)
        }
      }

      child.stdout?.on('data', (d) => {
        const s = String(d)
        if (input.agentId === 'agy') {
          stdoutLineBuf += s
          const lines = stdoutLineBuf.split('\n')
          stdoutLineBuf = lines.pop() ?? ''
          for (const l of lines) handleAgyStreamLine(l)
          return
        }
        stdoutChunks.push(s)
        for (const l of s.split('\n')) {
          if (l.trim()) postProgress(l)
        }
      })
      child.stderr?.on('data', (d) => {
        for (const l of String(d).split('\n')) {
          if (l.trim()) postProgress(l)
        }
      })

      // Poll design.pen every 900ms for live updates on canvas
      const watcher = setInterval(async () => {
        try {
          const cur = await readFile(filePath, 'utf8')
          if (cur !== lastContent) {
            JSON.parse(cur)
            lastContent = cur
            const withToken = preserveFileToken(cur, initialFileToken)
            record.documentJson = withToken
            orca.panels.post('pen.jobDocument', { jobId, docKey, documentJson: withToken })
            postProgress('Updated canvas preview…')
          }
        } catch {}
      }, 900)

      child.on('error', async (err) => {
        clearInterval(watcher)
        record.status = 'error'
        record.error = err.message
        record.child = undefined
        orca.panels.post('pen.jobDone', { jobId, docKey, ok: false, error: err.message })
        await rm(dir, { recursive: true, force: true }).catch(() => {})
      })

      child.on('close', async (code) => {
        clearInterval(watcher)
        record.child = undefined
        if (input.agentId === 'agy' && stdoutLineBuf.trim()) {
          handleAgyStreamLine(stdoutLineBuf)
        }
        try {
          const finalDocRaw = await readFile(filePath, 'utf8')
          const finalDoc = preserveFileToken(finalDocRaw, initialFileToken)
          const rawSummary =
            input.agentId === 'agy'
              ? agyResponseText.trim()
              : stripAnsi(stdoutChunks.join('')).trim()
          const summary = rawSummary.slice(-1200) || `Updated canvas with ${input.model || input.agentId}.`
          if (code === 0 || finalDocRaw !== initialJson) {
            record.status = 'done'
            record.documentJson = finalDoc
            record.summary = summary
            const durationMs = Date.now() - record.startedAt
            orca.panels.post('pen.jobDone', {
              jobId,
              docKey,
              ok: true,
              documentJson: finalDoc,
              summary,
              durationMs,
              activities: record.activities
            })
          } else {
            record.status = 'error'
            record.error = agyErrorText || lastOutput || `${bin} exited with code ${code}`
            orca.panels.post('pen.jobDone', { jobId, docKey, ok: false, error: record.error })
          }
        } catch (err) {
          record.status = 'error'
          record.error = agyErrorText || lastOutput || (err instanceof Error ? err.message : 'Failed to read output')
          orca.panels.post('pen.jobDone', { jobId, docKey, ok: false, error: record.error })
        } finally {
          await rm(dir, { recursive: true, force: true }).catch(() => {})
        }
      })
    })()

    return { ok: true, jobId }
  })
}
