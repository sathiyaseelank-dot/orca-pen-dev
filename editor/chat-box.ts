import { parsePenDocument, serializePenDocument, type PenDocument, type PenNode } from './pen-model'

export interface CliAgentInfo {
  id: string
  label: string
  bin: string
  penAgent: string
  installed: boolean
  path?: string | null
}

export interface ModelOption {
  id: string
  label: string
}

export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh'

interface GroupedModel {
  baseName: string
  efforts: Partial<Record<EffortLevel, string>>
  fallbackId: string
}

export interface ChatBoxOptions {
  mount: HTMLElement
  getDocument: () => PenDocument
  getSelectedNode: () => PenNode | null
  isReadOnly: () => boolean
  onApplyDocument: (doc: PenDocument) => void
  onStateChange?: () => void
  initialState?: {
    agentId?: string
    model?: string
    effort?: EffortLevel
    executionMode?: 'canvas' | 'terminal'
  }
}

export interface ChatBoxHandle {
  getState: () => { agentId: string; model: string; effort: EffortLevel; executionMode: 'canvas' | 'terminal' }
}

const EFFORT_LABELS: Array<{ key: EffortLevel; short: string }> = [
  { key: 'low', short: 'Low' },
  { key: 'medium', short: 'Med' },
  { key: 'high', short: 'High' },
  { key: 'xhigh', short: 'XHigh' }
]

const DEFAULT_AGENTS: CliAgentInfo[] = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', penAgent: 'claude', installed: true },
  { id: 'codex', label: 'OpenAI Codex', bin: 'codex', penAgent: 'codex', installed: true },
  { id: 'agy', label: 'Antigravity (agy)', bin: 'agy', penAgent: 'agy', installed: true },
  { id: 'copilot', label: 'GitHub Copilot', bin: 'copilot', penAgent: 'copilot', installed: true },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', penAgent: 'google', installed: false },
  { id: 'opencode', label: 'OpenCode', bin: 'opencode', penAgent: 'openrouter', installed: false },
  { id: 'cursor', label: 'Cursor Agent', bin: 'cursor', penAgent: 'cursor', installed: false }
]

const AGENT_MODELS: Record<string, ModelOption[]> = {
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

function groupModels(models: ModelOption[]): GroupedModel[] {
  const groups = new Map<string, GroupedModel>()
  for (const m of models) {
    const effortMatch = m.id.match(/-(low|medium|high|xhigh)$/)
    const labelEffort = m.label.match(/\s*\((Low|Medium|High|XHigh)\)$/i)
    // Only collapse into effort group if id has -low/-medium/-high/-xhigh and there are multiple or it's Gemini
    const canGroup = Boolean(effortMatch && labelEffort && !m.id.startsWith('gpt-oss'))
    const baseName = canGroup ? m.label.replace(/\s*\((Low|Medium|High|XHigh)\)$/i, '').trim() : m.label
    let g = groups.get(baseName)
    if (!g) {
      g = { baseName, efforts: {}, fallbackId: m.id }
      groups.set(baseName, g)
    }
    if (canGroup && effortMatch) {
      g.efforts[effortMatch[1] as EffortLevel] = m.id
    }
  }
  return Array.from(groups.values())
}

export function createChatBox(options: ChatBoxOptions): ChatBoxHandle {
  let cliAgents = [...DEFAULT_AGENTS]
  let selectedAgentId = options.initialState?.agentId || 'claude'
  let executionMode: 'canvas' | 'terminal' = options.initialState?.executionMode || 'canvas'
  let selectedEffort: EffortLevel = options.initialState?.effort || 'medium'
  const initialModels = AGENT_MODELS[selectedAgentId] ?? AGENT_MODELS.claude
  let selectedModel =
    options.initialState?.model && initialModels.some((m) => m.id === options.initialState?.model)
      ? options.initialState.model
      : initialModels[0].id
  let chatBusy = false

  const dock = document.createElement('div')
  dock.className = 'chat-dock'
  dock.innerHTML = `
    <div class="chat-status" id="chat-status">
      <span id="chat-status-text"></span>
      <button class="icon-btn-sm" id="chat-status-close" title="Dismiss" style="width:16px;height:16px;">×</button>
    </div>
    <div class="chat-box">
      <textarea class="chat-input" id="chat-input" rows="1" placeholder="Ask anything, describe a design or edit (@selected supported)..."></textarea>
      <div class="chat-bar">
        <div class="chat-bar-left">
          <button class="icon-btn-sm" id="chat-attach-btn" title="Mention selected node (@selected)">+</button>
          <div class="chat-pill-wrap">
            <button class="chat-pill-btn" id="chat-agent-btn" title="Select Terminal CLI Agent">
              <span class="agent-dot" id="chat-agent-dot"></span>
              <span id="chat-agent-label"></span>
              <span style="opacity:0.6;">⌄</span>
            </button>
            <div class="chat-popover" id="chat-agent-popover"></div>
          </div>
        </div>
        <div class="chat-bar-right">
          <div class="chat-pill-wrap">
            <button class="chat-pill-btn" id="chat-model-btn" title="Select Model">
              <span id="chat-model-label"></span>
              <span style="opacity:0.6;">⌄</span>
            </button>
            <div class="chat-popover right model-popover" id="chat-model-popover"></div>
          </div>
          <span class="chat-spinner" id="chat-spinner"></span>
          <button class="chat-send-btn" id="chat-send" title="Send (Enter)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
          </button>
        </div>
      </div>
    </div>
  `
  options.mount.appendChild(dock)

  const chatInput = dock.querySelector('#chat-input') as HTMLTextAreaElement
  const chatAgentBtn = dock.querySelector('#chat-agent-btn') as HTMLButtonElement
  const chatAgentDot = dock.querySelector('#chat-agent-dot') as HTMLElement
  const chatAgentLabel = dock.querySelector('#chat-agent-label') as HTMLElement
  const chatAgentPopover = dock.querySelector('#chat-agent-popover') as HTMLElement
  const chatModelBtn = dock.querySelector('#chat-model-btn') as HTMLButtonElement
  const chatModelLabel = dock.querySelector('#chat-model-label') as HTMLElement
  const chatModelPopover = dock.querySelector('#chat-model-popover') as HTMLElement
  const chatSend = dock.querySelector('#chat-send') as HTMLButtonElement
  const chatSpinner = dock.querySelector('#chat-spinner') as HTMLElement
  const chatStatus = dock.querySelector('#chat-status') as HTMLElement
  const chatStatusText = dock.querySelector('#chat-status-text') as HTMLElement

  const getActiveAgent = (): CliAgentInfo => cliAgents.find((a) => a.id === selectedAgentId) ?? cliAgents[0]

  const getActiveGroup = (): GroupedModel | undefined => {
    const groups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    return groups.find((g) => g.fallbackId === selectedModel || Object.values(g.efforts).includes(selectedModel)) ?? groups[0]
  }

  const renderAgentButton = () => {
    const agent = getActiveAgent()
    chatAgentLabel.textContent = executionMode === 'terminal' ? `${agent.label} (Term)` : agent.label
    chatAgentDot.classList.toggle('offline', !agent.installed)
  }

  const renderModelButton = () => {
    const group = getActiveGroup()
    if (!group) {
      chatModelLabel.textContent = selectedModel || 'default'
      return
    }
    const effortShort = EFFORT_LABELS.find((e) => e.key === selectedEffort)?.short ?? 'Med'
    const hasEfforts = Object.keys(group.efforts).length > 0
    chatModelLabel.innerHTML = hasEfforts
      ? `<span style="font-weight:500;">${group.baseName}</span> <span style="opacity:0.65;">${effortShort}</span>`
      : `<span>${group.baseName}</span>`
  }

  const refreshModelsForAgent = async (agentId: string) => {
    try {
      const res = (await orca.plugin.request('pen.listModels', { agentId })) as { models?: ModelOption[] }
      if (res?.models?.length) {
        AGENT_MODELS[agentId] = res.models
        if (selectedAgentId === agentId && !res.models.some((m) => m.id === selectedModel)) {
          selectedModel = res.models[0].id
          renderModelButton()
          options.onStateChange?.()
        }
      }
    } catch {}
  }

  const renderAgentPopover = () => {
    chatAgentPopover.innerHTML = ''
    const modeHead = document.createElement('div')
    modeHead.className = 'popover-head'
    modeHead.textContent = 'Run Mode'
    chatAgentPopover.appendChild(modeHead)

    for (const [mode, label] of [['canvas', 'Canvas (Edit .pen)'], ['terminal', 'Handoff to Orca Terminal']] as const) {
      const item = document.createElement('button')
      item.className = 'popover-item' + (executionMode === mode ? ' active' : '')
      item.innerHTML = `<span>${label}</span><span>${executionMode === mode ? '✓' : ''}</span>`
      item.onclick = (e) => {
        e.stopPropagation()
        executionMode = mode
        renderAgentButton()
        renderAgentPopover()
        options.onStateChange?.()
      }
      chatAgentPopover.appendChild(item)
    }

    const head = document.createElement('div')
    head.className = 'popover-head'
    head.style.marginTop = '4px'
    head.textContent = 'Terminal CLI Agents'
    chatAgentPopover.appendChild(head)

    for (const agent of cliAgents) {
      const item = document.createElement('button')
      item.className = 'popover-item' + (agent.id === selectedAgentId ? ' active' : '') + (!agent.installed ? ' disabled' : '')
      item.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:7px;">
          <span class="agent-dot ${agent.installed ? '' : 'offline'}"></span>
          <span>${agent.label}</span>
        </span>
        <span style="font-size:10.5px;opacity:0.6;">${agent.installed ? agent.bin : 'missing'}</span>
      `
      item.onclick = async (e) => {
        e.stopPropagation()
        selectedAgentId = agent.id
        const models = AGENT_MODELS[agent.id] ?? []
        selectedModel = models[0]?.id ?? ''
        renderAgentButton()
        renderModelButton()
        chatAgentPopover.classList.remove('open')
        options.onStateChange?.()
        await refreshModelsForAgent(agent.id)
      }
      chatAgentPopover.appendChild(item)
    }
  }

  const renderModelPopover = () => {
    chatModelPopover.innerHTML = ''
    chatModelPopover.onclick = (e) => e.stopPropagation()

    // Search row
    const searchRow = document.createElement('div')
    searchRow.className = 'model-search-row'
    searchRow.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`
    const searchInput = document.createElement('input')
    searchInput.className = 'model-search-input'
    searchInput.placeholder = 'Search models...'
    searchRow.appendChild(searchInput)
    chatModelPopover.appendChild(searchRow)

    // Model list
    const listEl = document.createElement('div')
    listEl.className = 'model-list'
    chatModelPopover.appendChild(listEl)

    const allGroups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    const renderItems = (query: string) => {
      listEl.innerHTML = ''
      const q = query.trim().toLowerCase()
      const filtered = q ? allGroups.filter((g) => g.baseName.toLowerCase().includes(q)) : allGroups
      if (filtered.length === 0) {
        listEl.innerHTML = `<div style="padding:10px;font-size:12px;opacity:0.55;text-align:center;">No matching models</div>`
        return
      }
      const activeGroup = getActiveGroup()
      for (const g of filtered) {
        const isActive = activeGroup?.baseName === g.baseName
        const btn = document.createElement('button')
        btn.className = 'model-item' + (isActive ? ' active' : '')
        btn.innerHTML = `<span>${g.baseName}</span><span>${isActive ? '✓' : ''}</span>`
        btn.onclick = () => {
          selectedModel = g.efforts[selectedEffort] ?? Object.values(g.efforts)[0] ?? g.fallbackId
          renderModelButton()
          chatModelPopover.classList.remove('open')
          options.onStateChange?.()
        }
        listEl.appendChild(btn)
      }
    }

    searchInput.addEventListener('input', () => renderItems(searchInput.value))
    renderItems('')

    // Effort bar
    const effortBar = document.createElement('div')
    effortBar.className = 'model-effort-bar'
    effortBar.innerHTML = `<span>Effort</span>`
    const pills = document.createElement('div')
    pills.className = 'effort-pills'
    for (const { key, short } of EFFORT_LABELS) {
      const btn = document.createElement('button')
      btn.className = 'effort-btn' + (selectedEffort === key ? ' active' : '')
      btn.textContent = short
      btn.onclick = () => {
        selectedEffort = key
        const g = getActiveGroup()
        if (g?.efforts[key]) {
          selectedModel = g.efforts[key]!
        }
        renderModelButton()
        renderModelPopover()
        options.onStateChange?.()
      }
      pills.appendChild(btn)
    }
    effortBar.appendChild(pills)
    chatModelPopover.appendChild(effortBar)

    requestAnimationFrame(() => searchInput.focus())
  }

  const updateChatSendState = () => {
    chatSend.classList.toggle('ready', !chatBusy && chatInput.value.trim().length > 0)
    chatSend.disabled = chatBusy
  }

  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto'
    chatInput.style.height = `${Math.min(110, chatInput.scrollHeight)}px`
    updateChatSendState()
  })

  chatAgentBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    chatModelPopover.classList.remove('open')
    renderAgentPopover()
    chatAgentPopover.classList.toggle('open')
  })

  chatModelBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    chatAgentPopover.classList.remove('open')
    const willOpen = !chatModelPopover.classList.contains('open')
    if (willOpen) renderModelPopover()
    chatModelPopover.classList.toggle('open', willOpen)
  })

  window.addEventListener('click', () => {
    chatAgentPopover.classList.remove('open')
    chatModelPopover.classList.remove('open')
  })

  dock.querySelector('#chat-attach-btn')!.addEventListener('click', () => {
    const node = options.getSelectedNode()
    const mention = node ? `@${node.name || node.id} ` : '@selected '
    chatInput.value = `${chatInput.value}${mention}`
    chatInput.focus()
    updateChatSendState()
  })

  dock.querySelector('#chat-status-close')!.addEventListener('click', () => {
    chatStatus.classList.remove('visible')
  })

  const sendChatPrompt = async () => {
    const rawPrompt = chatInput.value.trim()
    if (!rawPrompt || chatBusy || options.isReadOnly()) return

    const agent = getActiveAgent()
    const selNode = options.getSelectedNode()
    const prompt = selNode
      ? `${rawPrompt}\n\n(Selected node: id="${selNode.id}", name="${selNode.name ?? ''}", type="${selNode.type}")`
      : rawPrompt

    chatBusy = true
    chatSpinner.classList.add('visible')
    chatStatusText.textContent =
      executionMode === 'terminal'
        ? `Handoff to ${agent.label} terminal…`
        : `Generating with ${agent.label} (${selectedModel})…`
    chatStatus.classList.add('visible')
    updateChatSendState()

    try {
      if (executionMode === 'terminal') {
        const res = (await orca.plugin.request('pen.launchTerminalAgent', {
          agent: agent.bin,
          prompt
        })) as { ok: boolean; error?: string }
        if (!res?.ok) {
          chatStatusText.textContent = `Error: ${res?.error ?? 'Failed to launch terminal agent'}`
          return
        }
        chatInput.value = ''
        chatInput.style.height = 'auto'
        chatStatusText.textContent = `✓ Handed off to ${agent.label} terminal`
        return
      }

      const res = (await orca.plugin.request(
        'pen.generate',
        {
          prompt,
          agentId: agent.id,
          provider: agent.penAgent,
          model: selectedModel,
          documentJson: serializePenDocument(options.getDocument())
        },
        { timeoutMs: 120_000 }
      )) as { ok: boolean; documentJson?: string; error?: string }

      if (!res?.ok || !res.documentJson) {
        chatStatusText.textContent = `Error: ${res?.error ?? 'Generation failed'}`
        return
      }
      const parsed = parsePenDocument(res.documentJson)
      if (!parsed.ok) {
        chatStatusText.textContent = `Invalid .pen output: ${parsed.error}`
        return
      }
      chatInput.value = ''
      chatInput.style.height = 'auto'
      options.onApplyDocument(parsed.doc)
      chatStatusText.textContent = `✓ Updated canvas (${selectedModel})`
    } catch (err) {
      chatStatusText.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`
    } finally {
      chatBusy = false
      chatSpinner.classList.remove('visible')
      updateChatSendState()
    }
  }

  chatSend.addEventListener('click', () => void sendChatPrompt())
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendChatPrompt()
    }
  })

  renderAgentButton()
  renderModelButton()
  void (async () => {
    try {
      const res = (await orca.plugin.request('pen.listAgents')) as { agents?: CliAgentInfo[] }
      if (res?.agents?.length) {
        cliAgents = res.agents
        renderAgentButton()
      }
    } catch {}
    await refreshModelsForAgent(selectedAgentId)
  })()

  return {
    getState: () => ({ agentId: selectedAgentId, model: selectedModel, effort: selectedEffort, executionMode })
  }
}
