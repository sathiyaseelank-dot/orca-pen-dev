import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

interface GenerateInput {
  prompt: string
  provider: string
  model: string
  documentJson: string
}

function runPenCli(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      PATH: `/home/inkyank-01/.npm-global/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH ?? ''}`
    }
    const child = spawn('pen', args, { env })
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
