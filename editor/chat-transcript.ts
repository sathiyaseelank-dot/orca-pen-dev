// Renders worker-owned chat turns in the style of Orca's native chat:
// user bubble → "Working for / Worked for ›" rule → thoughts + grouped tool
// rows (collapsed once settled) → markdown answer → hover footer.

export type ChatItem =
  | { type: 'text'; id: string; text: string }
  | { type: 'thought'; id: string; text: string; durationMs?: number }
  | { type: 'tool'; id: string; kind: string; title: string; status: 'running' | 'completed' | 'failed'; detail?: string }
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
}

export interface TranscriptUi {
  openTurns: Set<string>
  openGroups: Set<string>
  openThoughts: Set<string>
  onPermissionDecision?: (turnId: string, itemId: string, decision: 'allow_once' | 'reject_once') => void
}

const svg = (body: string, size = 14) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

const ICONS = {
  chevron: svg('<path d="m9 18 6-6-6-6"/>'),
  copy: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  brain: svg('<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/>'),
  read: svg('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  execute: svg('<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  fetch: svg('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>'),
  other: svg('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>')
}

const toolIcon = (kind: string) => ICONS[kind as keyof typeof ICONS] ?? ICONS.other

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

const escapeHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const inlineMd = (t: string) =>
  escapeHtml(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')

export function renderMarkdown(text: string): string {
  const out: string[] = []
  let list: 'ul' | 'ol' | null = null
  let code: string[] | null = null
  const closeList = () => {
    if (list) out.push(`</${list}>`)
    list = null
  }
  for (const line of text.split('\n')) {
    if (line.trim().startsWith('```')) {
      if (code) {
        out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
        code = null
      } else {
        closeList()
        code = []
      }
      continue
    }
    if (code) {
      code.push(line)
      continue
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    const ul = line.match(/^\s*[-*]\s+(.*)$/)
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (h) {
      closeList()
      out.push(`<h4>${inlineMd(h[2])}</h4>`)
    } else if (ul || ol) {
      const kind = ul ? 'ul' : 'ol'
      if (list !== kind) {
        closeList()
        out.push(`<${kind}>`)
        list = kind
      }
      out.push(`<li>${inlineMd((ul ?? ol)![1])}</li>`)
    } else if (!line.trim()) {
      closeList()
    } else {
      closeList()
      out.push(`<p>${inlineMd(line)}</p>`)
    }
  }
  if (code) out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
  closeList()
  return out.join('')
}

type Tool = Extract<ChatItem, { type: 'tool' }>

const CATEGORY: Record<string, [string, string, string]> = {
  // kind: [settled verb, live verb, noun]
  read: ['Read', 'Reading', 'file'],
  edit: ['Edited', 'Editing', 'file'],
  execute: ['Ran', 'Running', 'command'],
  search: ['Searched', 'Searching', 'time'],
  fetch: ['Fetched', 'Fetching', 'page'],
  other: ['Used', 'Using', 'tool']
}

// "Edited 2 files and ran 3 commands" — categories in first-use order.
function toolSentence(tools: Tool[], live: boolean): string {
  const counts = new Map<string, number>()
  for (const t of tools) {
    const k = CATEGORY[t.kind] ? t.kind : 'other'
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const parts = [...counts].map(([k, n], i) => {
    const [done, doing, noun] = CATEGORY[k]
    const verb = live ? doing : done
    const v = i === 0 ? verb : verb.toLowerCase()
    return `${v} ${n} ${noun}${n === 1 ? '' : noun === 'time' ? 's' : 's'}`
  })
  if (parts.length <= 1) return parts[0] ?? ''
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
}

const el = (tag: string, cls: string, html?: string) => {
  const e = document.createElement(tag)
  e.className = cls
  if (html !== undefined) e.innerHTML = html
  return e
}

function copyButton(text: string): HTMLElement {
  const b = el('button', 'oc-icon-btn', ICONS.copy) as HTMLButtonElement
  b.title = 'Copy'
  b.onclick = () => {
    void navigator.clipboard?.writeText(text).then(() => {
      b.innerHTML = ICONS.check
      b.classList.add('ok')
      setTimeout(() => {
        b.innerHTML = ICONS.copy
        b.classList.remove('ok')
      }, 1500)
    })
  }
  return b
}

const timeLabel = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function statusText(turn: ChatTurn, now = Date.now()): string {
  const d = formatDuration((turn.endedAt ?? now) - turn.startedAt)
  if (turn.status === 'running') return `Working for ${d}`
  if (turn.status === 'cancelled') return `Interrupted after ${d}`
  if (turn.status === 'error') return `Failed after ${d}`
  return `Worked for ${d}`
}

function renderDetails(turn: ChatTurn, ui: TranscriptUi, rerender: () => void): HTMLElement {
  const box = el('div', 'oc-details')
  const live = turn.status === 'running'
  let group: Tool[] = []
  let groupIdx = 0
  const flush = () => {
    if (!group.length) return
    const tools = group
    const key = `${turn.id}:g${groupIdx++}`
    const groupLive = live && tools.some((t) => t.status === 'running')
    const open = ui.openGroups.has(key)
    const head = el('button', `oc-row oc-group${groupLive ? ' live' : ''}${open ? ' open' : ''}`)
    const failed = tools.filter((t) => t.status === 'failed').length
    const latest = tools[tools.length - 1]
    head.innerHTML =
      `<span class="oc-ico">${toolIcon(tools[0].kind)}</span>` +
      `<span class="oc-sentence"></span>` +
      (failed ? `<span class="oc-failed">${failed} failed</span>` : '') +
      (!groupLive && !failed ? `<span class="oc-ok">${ICONS.check}</span>` : '') +
      `<span class="oc-latest"></span>` +
      `<span class="oc-chev">${ICONS.chevron}</span>`
    head.querySelector('.oc-sentence')!.textContent = toolSentence(tools, groupLive)
    head.querySelector('.oc-latest')!.textContent = latest.detail ?? latest.title
    head.onclick = () => {
      if (open) ui.openGroups.delete(key)
      else ui.openGroups.add(key)
      rerender()
    }
    box.appendChild(head)
    if (open) {
      const list = el('div', 'oc-tool-list')
      for (const t of tools) {
        const line = el('div', `oc-row oc-tool${t.status === 'failed' ? ' failed' : ''}`)
        line.innerHTML = `<span class="oc-ico">${toolIcon(t.kind)}</span><span class="oc-verb"></span><span class="oc-target"></span>`
        line.querySelector('.oc-verb')!.textContent = t.title
        line.querySelector('.oc-target')!.textContent = t.detail ?? ''
        list.appendChild(line)
      }
      box.appendChild(list)
    }
    group = []
  }
  for (const item of turn.items) {
    if (item.type === 'tool') {
      group.push(item)
      continue
    }
    flush()
    if (item.type === 'thought') {
      const key = `${turn.id}:${item.id}`
      const open = ui.openThoughts.has(key)
      const label = item.durationMs !== undefined ? `Thought for ${formatDuration(item.durationMs)}` : 'Thought'
      const head = el('button', `oc-row oc-thought${open ? ' open' : ''}`)
      head.innerHTML = `<span class="oc-ico">${ICONS.brain}</span><span>${label}</span><span class="oc-chev">${ICONS.chevron}</span>`
      head.onclick = () => {
        if (open) ui.openThoughts.delete(key)
        else ui.openThoughts.add(key)
        rerender()
      }
      box.appendChild(head)
      if (open) box.appendChild(el('div', 'oc-thought-body oc-md', renderMarkdown(item.text)))
    } else if (item.type === 'permission') {
      const card = el('div', `oc-perm-card ${item.status}`)
      const title = escapeHtml(item.title || `Allow ${item.tool}?`)
      const detail = item.detail ? `<div class="oc-perm-detail">${escapeHtml(item.detail)}</div>` : ''
      if (item.status === 'pending') {
        card.innerHTML = `
          <div class="oc-perm-head">${title}</div>
          ${detail}
          <div class="oc-perm-actions">
            <button class="oc-perm-btn allow" data-decision="allow_once">Allow Once</button>
            <button class="oc-perm-btn reject" data-decision="reject_once">Reject</button>
          </div>
        `
        card.querySelectorAll('.oc-perm-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const decision = (btn as HTMLElement).dataset.decision as 'allow_once' | 'reject_once'
            ui.onPermissionDecision?.(turn.id, item.id, decision)
          })
        })
      } else {
        const badge = item.status === 'allowed' ? 'Allowed' : 'Rejected'
        card.innerHTML = `<div class="oc-perm-head">${title} <span class="oc-perm-badge">${badge}</span></div>${detail}`
      }
      box.appendChild(card)
    }
  }
  flush()
  return box
}

export function renderTranscript(container: HTMLElement, turns: ChatTurn[], ui: TranscriptUi, rerender: () => void) {
  const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 40
  container.innerHTML = ''
  turns.forEach((turn, idx) => {
    const isLast = idx === turns.length - 1
    const wrap = el('div', 'oc-turn')

    const userRow = el('div', 'oc-user-row')
    const bubble = el('div', 'oc-user-bubble')
    bubble.textContent = turn.prompt
    const userMeta = el('div', 'oc-meta oc-hover')
    userMeta.append(copyButton(turn.prompt), Object.assign(el('span', 'oc-time'), { textContent: timeLabel(turn.startedAt) }))
    userRow.append(bubble, userMeta)
    wrap.appendChild(userRow)

    const running = turn.status === 'running'
    const open = running || ui.openTurns.has(turn.id)
    const hasDetails = turn.items.some((i) => i.type !== 'text')
    const status = el('button', `oc-status${open ? ' open' : ''}${running ? ' running' : ''}`)
    status.dataset.turn = turn.id
    status.innerHTML = `<span class="oc-status-text"></span>${hasDetails && !running ? `<span class="oc-chev">${ICONS.chevron}</span>` : ''}`
    status.querySelector('.oc-status-text')!.textContent = statusText(turn)
    if (!running && hasDetails) {
      status.onclick = () => {
        if (ui.openTurns.has(turn.id)) ui.openTurns.delete(turn.id)
        else ui.openTurns.add(turn.id)
        rerender()
      }
    }
    wrap.appendChild(status)

    if (open && hasDetails) wrap.appendChild(renderDetails(turn, ui, rerender))

    const answer = turn.items
      .filter((i): i is Extract<ChatItem, { type: 'text' }> => i.type === 'text')
      .map((i) => i.text)
      .join('\n\n')
      .trim()
    if (answer) wrap.appendChild(el('div', 'oc-answer oc-md', renderMarkdown(answer)))

    if (running) {
      const act = el('div', 'oc-activity', `<span class="oc-spinner"></span><span class="oc-activity-text"></span>`)
      act.querySelector('.oc-activity-text')!.textContent = turn.activity || 'Working…'
      wrap.appendChild(act)
    }
    if (turn.error && turn.status !== 'cancelled') {
      const err = el('div', 'oc-error')
      err.textContent = turn.error
      wrap.appendChild(err)
    }
    if (!running) {
      const meta = el('div', `oc-meta${isLast ? '' : ' oc-hover'}`)
      meta.appendChild(copyButton(answer || turn.error || ''))
      meta.appendChild(Object.assign(el('span', 'oc-time'), { textContent: timeLabel(turn.endedAt ?? turn.startedAt) }))
      wrap.appendChild(meta)
    }
    container.appendChild(wrap)
  })
  if (nearBottom) container.scrollTop = container.scrollHeight
}
