import { spawn, type ChildProcess } from 'node:child_process'

export type Json = Record<string, unknown>

export class AcpClient {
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
