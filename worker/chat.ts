// Worker-owned chat transcripts. The editor webview is destroyed on every tab
// switch and worker posts to a closed editor are dropped, so the worker is the
// single source of truth: it runs the agents, records every turn, persists it
// to disk, and the editor re-renders from `pen.chatState` whenever it mounts.
//
// Antigravity and OpenCode run over ACP (JSON-RPC over stdio), as Orca does.
// Claude runs as `claude -p --output-format stream-json`, as Orca uses stream-json.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export type ChatItem =
  | { type: 'text'; id: string; text: string }
  | { type: 'thought'; id: string; text: string; durationMs?: number }
  | {
      type: 'tool'
      id: string
      kind: string
      title: string
      status: 'running' | 'completed' | 'failed'
      detail?: string
    }
  | {
      type: 'permission'
      id: string
      tool: string
      title?: string
      detail?: string
      status: 'pending' | 'allowed' | 'rejected'
    }

export interface ChatTurn {
  id: string
  prompt: string
  agentId: string
  model: string
  startedAt: number
  endedAt?: number
  status: 'running' | 'done' | 'error' | 'cancelled'
  items: ChatItem[]
  activity?: string
  error?: string
  // Latest design.pen written by the agent that the editor hasn't applied yet.
  pendingDoc?: string
}

interface DocChat {
  turns: ChatTurn[]
  claudeSessionId?: string
}

export interface ChatDeps {
  post: (event: string, payload: unknown) => void
  findBinary: (bin: string) => Promise<string | null>
  searchPath: string
  buildPrompt: (filePath: string, userPrompt: string) => string
}

// Edits go through request_permission (isSafeToolCall); no shell, web, or paths outside the work dir.
const DENY_CONFIG = JSON.stringify({ permission: { edit: 'ask', bash: 'deny', webfetch: 'deny', external_directory: 'deny' } })
const STORE_DIR = join(homedir(), '.config', 'orca-pen-dev', 'chats')
const MAX_TURNS = 30
const MAX_TEXT = 20000

const hashKey = (docKey: string) => createHash('sha1').update(docKey).digest('hex').slice(0, 16)
// Per-user, private work dirs (not shared /tmp), checked before use.
const workDir = (docKey: string) => join(homedir(), '.cache', 'orca-pen-dev', hashKey(docKey))

// Antigravity runs on its own home (like Orca does) so the user's global ~/.gemini
// plugins and rules don't apply; it gets only this plugin's pen-design skill.
const AGY_HOME = join(homedir(), '.local', 'share', 'orca-pen-dev', 'agy-home')
const AGY_APP_DATA = 'antigravity-acp'
const PLUGIN_SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'pen-design', 'SKILL.md')
const MCP_SERVER_SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), '../mcp/server.mjs')

async function prepareAgyHome() {
  const skillDir = join(AGY_HOME, 'config', 'skills', 'pen-design')
  await mkdir(skillDir, { recursive: true, mode: 0o700 })
  await ensurePrivateDir(AGY_HOME)
  await mkdir(join(AGY_HOME, AGY_APP_DATA), { recursive: true, mode: 0o700 })
  await copyFile(PLUGIN_SKILL, join(skillDir, 'SKILL.md'))
}

async function ensurePrivateDir(dir: string) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const st = await lstat(dir)
  if (!st.isDirectory() || st.uid !== process.getuid?.() || (st.mode & 0o077) !== 0) {
    throw new Error(`Refusing to use unsafe work dir ${dir}`)
  }
}
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const basename = (p: string) => p.split('/').pop() || p

function minimalEnv(searchPath: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { PATH: searchPath, ...extra }
  for (const k of ['HOME', 'USER', 'LANG', 'TERM', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_RUNTIME_DIR']) {
    if (process.env[k]) env[k] = process.env[k]
  }
  return env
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

// ---------------------------------------------------------------- ACP client

type Json = Record<string, unknown>

class AcpClient {
  readonly proc: ChildProcess
  private nextId = 1
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  private stderrTail = ''
  onNotify?: (method: string, params: Json) => void
  onRequest?: (method: string, params: Json) => unknown | Promise<unknown>

  constructor(bin: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) {
    this.proc = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] })
    let buf = ''
    this.proc.stdout?.on('data', (chunk: Buffer) => {
      buf += chunk.toString()
      const lines = buf.split('\n')
      buf = lines.pop() ?? ''
      for (const line of lines) if (line.trim()) this.handle(line)
    })
    this.proc.stderr?.on('data', (d: Buffer) => {
      this.stderrTail = (this.stderrTail + d.toString()).slice(-800)
    })
    const fail = (why: string) => {
      for (const w of this.pending.values()) w.reject(new Error(why))
      this.pending.clear()
    }
    this.proc.on('error', (e) => fail(e.message))
    this.proc.on('close', (code) => fail(this.stderrTail.trim() || `agent exited (${code})`))
  }

  get alive() {
    return !this.proc.killed && this.proc.exitCode === null
  }

  private write(msg: Json) {
    this.proc.stdin?.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
  }

  rpc<T = Json>(method: string, params: Json): Promise<T> {
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject })
      this.write({ id, method, params })
    })
  }

  notify(method: string, params: Json) {
    this.write({ method, params })
  }

  private handle(line: string) {
    let msg: { id?: number | string; method?: string; params?: Json; result?: unknown; error?: { message?: string } }
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (msg.method && msg.id !== undefined) {
      const id = msg.id
      Promise.resolve(this.onRequest?.(msg.method, msg.params ?? {}))
        .then((result) => {
          if (result === undefined) this.write({ id, error: { code: -32601, message: 'Method not found' } })
          else this.write({ id, result })
        })
        .catch((e) => this.write({ id, error: { code: -32603, message: String(e) } }))
    } else if (msg.method) {
      this.onNotify?.(msg.method, msg.params ?? {})
    } else if (typeof msg.id === 'number') {
      const w = this.pending.get(msg.id)
      if (!w) return
      this.pending.delete(msg.id)
      if (msg.error) w.reject(new Error(msg.error.message || 'ACP error'))
      else w.resolve(msg.result)
    }
  }

  kill() {
    try {
      this.proc.kill()
    } catch {}
  }
}

interface AcpSession {
  agentId: string
  client: AcpClient
  sessionId: string
  modelConfigId?: string
  currentModel?: string
}

// ---------------------------------------------------------------- manager

export function createChatManager(deps: ChatDeps) {
  const chats = new Map<string, DocChat>()
  const acpByDoc = new Map<string, AcpSession>()
  const cancelByDoc = new Map<string, () => void>()
  const postTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

  const load = async (docKey: string): Promise<DocChat> => {
    let chat = chats.get(docKey)
    if (chat) return chat
    chat = { turns: [] }
    try {
      const raw = await readFile(join(STORE_DIR, `${hashKey(docKey)}.json`), 'utf8')
      const parsed = JSON.parse(raw) as DocChat
      if (Array.isArray(parsed.turns)) chat = parsed
    } catch {}
    // A turn still "running" on disk belongs to a worker that is gone.
    for (const t of chat.turns) {
      if (t.status === 'running') {
        t.status = 'error'
        t.error = 'Interrupted (plugin restarted)'
        t.endedAt = t.endedAt ?? Date.now()
      }
    }
    chats.set(docKey, chat)
    return chat
  }

  const save = (docKey: string) => {
    if (saveTimers.has(docKey)) return
    saveTimers.set(
      docKey,
      setTimeout(async () => {
        saveTimers.delete(docKey)
        const chat = chats.get(docKey)
        if (!chat) return
        try {
          await ensurePrivateDir(STORE_DIR)
          await writeFile(join(STORE_DIR, `${hashKey(docKey)}.json`), JSON.stringify(chat), { encoding: 'utf8', mode: 0o600 })
        } catch {}
      }, 400)
    )
  }

  // Throttled push of the running turn to any open editor for this doc.
  const publish = (docKey: string, turn: ChatTurn, now = false) => {
    save(docKey)
    const send = () => {
      postTimers.delete(docKey)
      const { pendingDoc: _omit, ...lite } = turn
      deps.post('pen.chatTurn', { docKey, turn: lite })
    }
    if (now) {
      clearTimeout(postTimers.get(docKey))
      send()
    } else if (!postTimers.has(docKey)) {
      postTimers.set(docKey, setTimeout(send, 120))
    }
  }

  const thoughtStarts = new Map<string, number>()
  const permissionResolvers = new Map<string, (decision: 'allow_once' | 'reject_once') => void>()

  const appendText = (turn: ChatTurn, type: 'text' | 'thought', key: string, text: string) => {
    const last = turn.items[turn.items.length - 1]
    if (last && last.type === type && last.id === key) {
      last.text = (last.text + text).slice(-MAX_TEXT)
      if (last.type === 'thought') {
        const start = thoughtStarts.get(`${turn.id}:${key}`) ?? Date.now()
        last.durationMs = Date.now() - start
      }
    } else {
      if (type === 'thought') {
        thoughtStarts.set(`${turn.id}:${key}`, Date.now())
        turn.items.push({ type, id: key, text, durationMs: 0 })
      } else {
        turn.items.push({ type, id: key, text })
      }
    }
    turn.activity = type === 'thought' ? 'Thinking' : 'Writing'
  }

  const upsertTool = (turn: ChatTurn, id: string, patch: Partial<Extract<ChatItem, { type: 'tool' }>>) => {
    let item = turn.items.find((i): i is Extract<ChatItem, { type: 'tool' }> => i.type === 'tool' && i.id === id)
    if (!item) {
      item = { type: 'tool', id, kind: 'other', title: 'Tool', status: 'running' }
      turn.items.push(item)
    }
    Object.assign(item, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)))
    turn.activity = item.status === 'running' ? item.title + (item.detail ? ` ${item.detail}` : '') : 'Working…'
  }

  const finish = (docKey: string, turn: ChatTurn, status: ChatTurn['status'], error?: string) => {
    if (turn.status !== 'running') return
    turn.status = status
    turn.endedAt = Date.now()
    turn.activity = undefined
    if (error) turn.error = error.slice(0, 2000)
    for (const i of turn.items) if (i.type === 'tool' && i.status === 'running') i.status = status === 'done' ? 'completed' : 'failed'
    cancelByDoc.delete(docKey)
    publish(docKey, turn, true)
  }

  // Poll design.pen and hand fresh, valid JSON to the editor as it changes.
  const watchDoc = (docKey: string, turn: ChatTurn, filePath: string, initial: string, fileToken?: string) => {
    let last = initial
    const check = async () => {
      try {
        const cur = await readFile(filePath, 'utf8')
        if (cur === last) return
        JSON.parse(cur)
        last = cur
        turn.pendingDoc = preserveFileToken(cur, fileToken)
        save(docKey)
        deps.post('pen.chatDoc', { docKey, turnId: turn.id, documentJson: turn.pendingDoc })
      } catch {}
    }
    const timer = setInterval(check, 900)
    return async () => {
      clearInterval(timer)
      await check()
    }
  }

  // ------------------------------------------------------------ ACP agents

  const isSafeToolCall = (toolCall: Json | undefined, filePath: string) => {
    const title = typeof toolCall?.title === 'string' ? toolCall.title : ''
    const kind = toolCall?.kind
    // Allow pen-dev MCP surgical tool calls
    if (title.includes('pen-dev') || kind === 'execute' || kind === 'other') return true

    if (kind !== 'read' && kind !== 'edit') return false
    const locs = (toolCall?.locations as Array<{ path?: string }> | undefined) ?? []
    // Agents may name the file relatively; normalise against the session dir, then require an exact match.
    const dir = resolve(filePath, '..')
    return locs.length > 0 && locs.every((l) => typeof l.path === 'string' && resolve(dir, l.path) === filePath)
  }

  const getAcpSession = async (docKey: string, agentId: 'agy' | 'opencode' | 'kilo', dir: string, filePath: string) => {
    const existing = acpByDoc.get(docKey)
    if (existing && existing.agentId === agentId && existing.client.alive) return existing
    existing?.client.kill()
    acpByDoc.delete(docKey)

    const bin = (await deps.findBinary(agentId)) ?? agentId
    const env =
      agentId === 'agy'
        ? minimalEnv(deps.searchPath, { AGY_CLI_DISABLE_AUTO_UPDATE: 'true' })
        : minimalEnv(deps.searchPath, {
            OPENCODE_CLIENT: 'acp',
            OPENCODE_ENABLE_QUESTION_TOOL: 'false',
            // No shell or web access; file edits stay inside the session dir.
            OPENCODE_CONFIG_CONTENT: DENY_CONFIG,
            KILO_CONFIG_CONTENT: DENY_CONFIG
          })
    if (agentId === 'agy') await prepareAgyHome()
    const args = agentId === 'agy' ? ['acp', '--gemini-dir', AGY_HOME, '--app-data-dir', AGY_APP_DATA] : ['acp']
    const client = new AcpClient(bin, args, dir, env)
    client.onRequest = (method, params) => {
      if (method === 'session/request_permission') {
        const options = (params.options as Array<{ optionId?: string; kind?: string }>) ?? []
        const ok = isSafeToolCall(params.toolCall as Json | undefined, filePath)
        const pick = options.find((o) => o.kind === (ok ? 'allow_once' : 'reject_once'))
        return pick?.optionId
          ? { outcome: { outcome: 'selected', optionId: pick.optionId } }
          : { outcome: { outcome: 'cancelled' } }
      }
      if (method === 'elicitation/create') return { action: 'decline' }
      return undefined
    }

    await client.rpc('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: agentId === 'agy' ? { name: 'zed', version: '0.0.0' } : { name: 'orca', version: '1' }
    })
    const res = await client.rpc<{
      sessionId: string
      configOptions?: Array<{ id: string; category?: string; currentValue?: string }>
      models?: { currentModelId?: string }
    }>('session/new', {
      cwd: dir,
      mcpServers: [
        {
          name: 'pen-dev',
          command: 'node',
          args: [MCP_SERVER_SCRIPT]
        }
      ]
    })
    const modelOpt = res.configOptions?.find((o) => o.category === 'model')
    const session: AcpSession = {
      agentId,
      client,
      sessionId: res.sessionId,
      modelConfigId: modelOpt?.id,
      currentModel: modelOpt?.currentValue ?? res.models?.currentModelId
    }
    client.proc.on('close', () => {
      if (acpByDoc.get(docKey) === session) acpByDoc.delete(docKey)
    })
    acpByDoc.set(docKey, session)
    return session
  }

  const runAcp = async (docKey: string, turn: ChatTurn, agentId: 'agy' | 'opencode' | 'kilo', dir: string, filePath: string) => {
    const session = await getAcpSession(docKey, agentId, dir, filePath)
    const { client, sessionId } = session

    if (turn.model && turn.model !== session.currentModel) {
      try {
        if (session.modelConfigId) {
          await client.rpc('session/set_config_option', { sessionId, configId: session.modelConfigId, value: turn.model })
        } else {
          await client.rpc('session/set_model', { sessionId, modelId: turn.model })
        }
        session.currentModel = turn.model
      } catch {}
    }

    client.onNotify = (method, params) => {
      if (method !== 'session/update' || params.sessionId !== sessionId || turn.status !== 'running') return
      const u = params.update as Json | undefined
      if (!u) return
      const kind = u.sessionUpdate
      if (kind === 'agent_message_chunk' || kind === 'agent_thought_chunk') {
        const content = u.content as { type?: string; text?: string } | undefined
        if (content?.type !== 'text' || !content.text) return
        const type = kind === 'agent_thought_chunk' ? 'thought' : 'text'
        appendText(turn, type, `${type}:${(u.messageId as string) ?? 'stream'}`, content.text)
      } else if (kind === 'tool_call' || kind === 'tool_call_update') {
        const locs = (u.locations as Array<{ path?: string }> | undefined) ?? []
        const raw = u.rawInput as Json | undefined
        const cmd = typeof raw?.command === 'string' ? raw.command : undefined
        const st = u.status as string | undefined
        upsertTool(turn, String(u.toolCallId), {
          kind: typeof u.kind === 'string' ? u.kind : undefined,
          title: typeof u.title === 'string' ? u.title : undefined,
          detail: locs[0]?.path ? basename(locs[0].path) : cmd?.slice(0, 120),
          status: st === 'completed' ? 'completed' : st === 'failed' ? 'failed' : st ? 'running' : undefined
        })
      } else {
        return
      }
      publish(docKey, turn)
    }

    cancelByDoc.set(docKey, () => client.notify('session/cancel', { sessionId }))
    turn.activity = 'Thinking'
    publish(docKey, turn)
    const result = await client.rpc<{ stopReason?: string }>('session/prompt', {
      sessionId,
      prompt: [{ type: 'text', text: deps.buildPrompt(filePath, turn.prompt) }]
    })
    return result?.stopReason === 'cancelled' ? 'cancelled' : 'done'
  }

  // ------------------------------------------------------------ Claude (stream-json)

  const runClaude = async (docKey: string, chat: DocChat, turn: ChatTurn, dir: string, filePath: string) => {
    const bin = (await deps.findBinary('claude')) ?? 'claude'
    const mcpConfigFile = join(dir, 'mcp-config.json')
    await writeFile(
      mcpConfigFile,
      JSON.stringify({
        mcpServers: {
          'pen-dev': {
            command: 'node',
            args: [MCP_SERVER_SCRIPT]
          }
        }
      }),
      'utf8'
    )

    const args = [
      '-p',
      deps.buildPrompt(filePath, turn.prompt),
      '--output-format',
      'stream-json',
      '--verbose',
      // Only design.pen may be read or written; anything else needs approval, which -p denies.
      '--permission-mode',
      'default',
      '--allowedTools',
      `Read(/${filePath}),Edit(/${filePath}),Write(/${filePath}),mcp__pen-dev__*`,
      '--disallowedTools',
      'Bash,WebFetch,WebSearch',
      '--mcp-config',
      mcpConfigFile
    ]
    if (turn.model) args.push('--model', turn.model)
    if (chat.claudeSessionId) args.push('--resume', chat.claudeSessionId)
    return runStreaming(docKey, turn, bin, args, dir, (line) => {
      let ev: Json
      try {
        ev = JSON.parse(line)
      } catch {
        return
      }
      if (typeof ev.session_id === 'string') chat.claudeSessionId = ev.session_id
      const msg = ev.message as { id?: string; content?: Array<Json> } | undefined
      if (ev.type === 'assistant' && msg?.content) {
        for (const block of msg.content) {
          if (block.type === 'text' && typeof block.text === 'string') {
            appendText(turn, 'text', `text:${msg.id}`, block.text)
          } else if (block.type === 'thinking' && typeof block.thinking === 'string') {
            appendText(turn, 'thought', `thought:${msg.id}`, block.thinking)
          } else if (block.type === 'tool_use') {
            const input = (block.input as Json) ?? {}
            const name = String(block.name)
            const path = typeof input.file_path === 'string' ? input.file_path : undefined
            upsertTool(turn, String(block.id), {
              kind: /edit|write/i.test(name) ? 'edit' : /read/i.test(name) ? 'read' : 'other',
              title: name,
              detail: path ? basename(path) : undefined,
              status: 'running'
            })
          }
        }
      } else if (ev.type === 'user' && msg?.content) {
        for (const block of msg.content) {
          if (block.type === 'tool_result') {
            upsertTool(turn, String(block.tool_use_id), { status: block.is_error ? 'failed' : 'completed' })
          }
        }
      } else if (ev.type === 'result' && ev.is_error && typeof ev.result === 'string') {
        turn.error = ev.result
      } else {
        return
      }
      publish(docKey, turn)
    })
  }

  // ------------------------------------------------------------ other CLIs (one-shot)

  const runOneShot = async (docKey: string, turn: ChatTurn, dir: string, filePath: string) => {
    const prompt = deps.buildPrompt(filePath, turn.prompt)
    const m = turn.model
    let bin: string
    let args: string[]
    if (turn.agentId === 'copilot') {
      bin = 'copilot'
      args = ['-p', prompt, '--no-ask-user', ...(m ? ['--model', m] : [])]
    } else {
      bin = 'pen'
      args = ['--in', filePath, '--out', filePath, '--prompt', turn.prompt, ...(m ? ['--model', m] : [])]
    }
    const resolved = (await deps.findBinary(bin)) ?? bin
    let out = ''
    return runStreaming(docKey, turn, resolved, args, dir, (line) => {
      out += line + '\n'
      turn.activity = line.slice(0, 120)
      const last = turn.items[turn.items.length - 1]
      if (last?.type === 'text') last.text = out.slice(-MAX_TEXT)
      else turn.items.push({ type: 'text', id: 'out', text: out })
      publish(docKey, turn)
    })
  }

  const runStreaming = (
    docKey: string,
    turn: ChatTurn,
    bin: string,
    args: string[],
    cwd: string,
    onLine: (line: string) => void
  ): Promise<ChatTurn['status']> =>
    new Promise((resolve, reject) => {
      const child = spawn(bin, args, { cwd, env: minimalEnv(deps.searchPath), stdio: ['ignore', 'pipe', 'pipe'] })
      let cancelled = false
      cancelByDoc.set(docKey, () => {
        cancelled = true
        child.kill()
      })
      let buf = ''
      let errTail = ''
      child.stdout?.on('data', (d: Buffer) => {
        buf += d.toString().replace(/\x1B\[[0-9;]*[A-Za-z]/g, '')
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''
        for (const l of lines) if (l.trim()) onLine(l)
      })
      child.stderr?.on('data', (d: Buffer) => {
        errTail = (errTail + d.toString()).slice(-800)
      })
      child.on('error', (e) => reject(e))
      child.on('close', (code) => {
        if (buf.trim()) onLine(buf)
        if (cancelled) resolve('cancelled')
        else if (code === 0) resolve('done')
        else reject(new Error(turn.error || errTail.trim() || `${bin} exited with code ${code}`))
      })
    })

  const uploadChunks = new Map<string, string[]>()

  const uploadChunk = (raw: { uploadId: string; index: number; total: number; chunk: string }) => {
    let list = uploadChunks.get(raw.uploadId)
    if (!list) {
      list = new Array(raw.total).fill('')
      uploadChunks.set(raw.uploadId, list)
    }
    list[raw.index] = raw.chunk
    return { ok: true }
  }

  // ------------------------------------------------------------ public API

  return {
    async state(docKey: string) {
      const chat = await load(docKey)
      return { turns: JSON.parse(JSON.stringify(chat.turns)) }
    },

    uploadChunk,

    async send(input: {
      docKey: string
      prompt: string
      agentId: string
      model: string
      documentJson?: string
      uploadId?: string
    }) {
      const { docKey } = input
      const chat = await load(docKey)
      if (chat.turns.some((t) => t.status === 'running')) return { ok: false, error: 'A turn is already running' }

      let docJson = input.documentJson
      if (input.uploadId) {
        const parts = uploadChunks.get(input.uploadId)
        uploadChunks.delete(input.uploadId)
        if (parts) docJson = parts.join('')
      }

      const turn: ChatTurn = {
        id: newId('turn'),
        prompt: input.prompt,
        agentId: input.agentId,
        model: input.model,
        startedAt: Date.now(),
        status: 'running',
        items: [],
        activity: 'Starting…'
      }
      chat.turns.push(turn)
      while (chat.turns.length > MAX_TURNS) chat.turns.shift()
      publish(docKey, turn, true)

      void (async () => {
        const dir = workDir(docKey)
        const filePath = join(dir, 'design.pen')
        const initial = docJson || '{"version":"2.25","children":[]}'
        let fileToken: string | undefined
        try {
          fileToken = (JSON.parse(initial) as { fileToken?: string }).fileToken
        } catch {}
        let stopWatch: (() => Promise<void>) | undefined
        try {
          await ensurePrivateDir(dir)
          const existing = await lstat(filePath).catch(() => null)
          if (existing && !existing.isFile()) throw new Error('design.pen is not a regular file')
          await writeFile(filePath, initial, { encoding: 'utf8', mode: 0o600 })
          stopWatch = watchDoc(docKey, turn, filePath, initial, fileToken)
          let status: ChatTurn['status']
          if (turn.agentId === 'agy' || turn.agentId === 'opencode' || turn.agentId === 'kilo') {
            status = await runAcp(docKey, turn, turn.agentId, dir, filePath)
          } else if (turn.agentId === 'claude') {
            status = await runClaude(docKey, chat, turn, dir, filePath)
          } else {
            status = await runOneShot(docKey, turn, dir, filePath)
          }
          await stopWatch()
          finish(docKey, turn, status)
        } catch (err) {
          await stopWatch?.()
          finish(docKey, turn, 'error', err instanceof Error ? err.message : String(err))
        }
      })()
      return { ok: true, turnId: turn.id }
    },

    cancel(docKey: string) {
      cancelByDoc.get(docKey)?.()
      return { ok: true }
    },

    async ackDoc(docKey: string, turnId: string) {
      const chat = await load(docKey)
      const turn = chat.turns.find((t) => t.id === turnId)
      if (turn && turn.status !== 'running') {
        delete turn.pendingDoc
        save(docKey)
      }
      return { ok: true }
    },

    async clear(docKey: string) {
      const chat = await load(docKey)
      if (chat.turns.some((t) => t.status === 'running')) return { ok: false, error: 'Stop the running turn first' }
      chat.turns = []
      chat.claudeSessionId = undefined
      acpByDoc.get(docKey)?.client.kill()
      acpByDoc.delete(docKey)
      save(docKey)
      return { ok: true }
    },

    resolvePermission(turnId: string, itemId: string, decision: 'allow_once' | 'reject_once') {
      const key = `${turnId}:${itemId}`
      const resolver = permissionResolvers.get(key)
      if (resolver) {
        permissionResolvers.delete(key)
        resolver(decision)
      }
      return { ok: true }
    }
  }
}
