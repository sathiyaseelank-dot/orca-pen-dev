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

const AGENT_SVGS: Record<string, string> = {
  claude:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2v5M12 17v5M2 12h5M17 12h5M4.9 4.9l3.6 3.6M15.5 15.5l3.6 3.6M19.1 4.9l-3.6 3.6M8.5 15.5l-3.6 3.6M8.2 2.8l1.9 4.6M13.9 16.6l1.9 4.6M21.2 8.2l-4.6 1.9M7.4 13.9l-4.6 1.9" stroke="#D97757" stroke-width="2" stroke-linecap="round"/></svg>',
  codex:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><circle cx="15.5" cy="11" r="4"/><circle cx="14" cy="15" r="4"/><circle cx="10" cy="15" r="4"/><circle cx="8.5" cy="11" r="4"/></svg>',
  agy:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="agyG" x1="4" y1="20" x2="20" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B82F6"/><stop offset="45%" stop-color="#22C55E"/><stop offset="75%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#EF4444"/></linearGradient></defs><path d="M5 20C8.5 13 10.2 4 12 4s3.5 9 7 16c-1.8 0-3.2-2.2-7-2.2S6.8 20 5 20Z" fill="url(#agyG)"/></svg>',
  copilot:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 0 1 16 0v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3Z"/><rect x="7" y="10" width="4" height="4" rx="1"/><rect x="13" y="10" width="4" height="4" rx="1"/><path d="M10 15v1M14 15v1"/></svg>',
  gemini:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2c1.2 5.2 4.8 8.8 10 10-5.2 1.2-8.8 4.8-10 10-1.2-5.2-4.8-8.8-10-10 5.2-1.2 8.8-4.8 10-10Z" fill="#4F46E5"/></svg>',
  opencode:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="4" fill="#18181b"/><path d="M8 9h8M8 13h5M8 16h8" stroke="#facc15" stroke-width="1.8" stroke-linecap="round"/></svg>',
  cursor:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>'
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
  { id: 'agy', label: 'Antigravity', bin: 'agy', penAgent: 'agy', installed: true },
  { id: 'copilot', label: 'GitHub Copilot', bin: 'copilot', penAgent: 'copilot', installed: true },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', penAgent: 'google', installed: false },
  { id: 'opencode', label: 'OpenCode', bin: 'opencode', penAgent: 'openrouter', installed: false },
  { id: 'cursor', label: 'Cursor', bin: 'cursor', penAgent: 'cursor', installed: false }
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
        </div>
        <div class="chat-bar-right">
          <div class="chat-pill-wrap">
            <button class="chat-pill-btn" id="chat-picker-btn" title="Select Agent & Model">
              <span id="chat-picker-icon" style="display:inline-flex;align-items:center;"></span>
              <span id="chat-picker-label"></span>
              <span style="opacity:0.6;">⌄</span>
            </button>
            <div class="chat-popover right agent-model-popover" id="chat-picker-popover"></div>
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
  const chatPickerBtn = dock.querySelector('#chat-picker-btn') as HTMLButtonElement
  const chatPickerIcon = dock.querySelector('#chat-picker-icon') as HTMLElement
  const chatPickerLabel = dock.querySelector('#chat-picker-label') as HTMLElement
  const chatPickerPopover = dock.querySelector('#chat-picker-popover') as HTMLElement
  const chatSend = dock.querySelector('#chat-send') as HTMLButtonElement
  const chatSpinner = dock.querySelector('#chat-spinner') as HTMLElement
  const chatStatus = dock.querySelector('#chat-status') as HTMLElement
  const chatStatusText = dock.querySelector('#chat-status-text') as HTMLElement

  const getActiveAgent = (): CliAgentInfo => cliAgents.find((a) => a.id === selectedAgentId) ?? cliAgents[0]

  const getActiveGroup = (): GroupedModel | undefined => {
    const groups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    return groups.find((g) => g.fallbackId === selectedModel || Object.values(g.efforts).includes(selectedModel)) ?? groups[0]
  }

  const renderPickerButton = () => {
    const agent = getActiveAgent()
    const group = getActiveGroup()
    chatPickerIcon.innerHTML = AGENT_SVGS[agent.id] ?? ''
    const modelText = group ? group.baseName : selectedModel || 'default'
    const effortShort = EFFORT_LABELS.find((e) => e.key === selectedEffort)?.short ?? 'Med'
    const hasEfforts = group ? Object.keys(group.efforts).length > 0 : false
    const modeTag = executionMode === 'terminal' ? ' (Term)' : ''
    chatPickerLabel.innerHTML =
      `<span style="font-weight:600;">${agent.label}${modeTag}</span>` +
      `<span style="opacity:0.45;margin:0 4px;">·</span>` +
      `<span style="opacity:0.8;">${modelText}${hasEfforts ? ` ${effortShort}` : ''}</span>`
  }

  const refreshModelsForAgent = async (agentId: string) => {
    try {
      const res = (await orca.plugin.request('pen.listModels', { agentId })) as { models?: ModelOption[] }
      if (res?.models?.length) {
        AGENT_MODELS[agentId] = res.models
        if (selectedAgentId === agentId && !res.models.some((m) => m.id === selectedModel)) {
          selectedModel = res.models[0].id
          renderPickerButton()
          options.onStateChange?.()
        }
      }
    } catch {}
  }

  const renderPickerPopover = () => {
    chatPickerPopover.innerHTML = ''
    chatPickerPopover.onclick = (e) => e.stopPropagation()

    const tooltip = document.createElement('div')
    tooltip.className = 'rail-tooltip'
    chatPickerPopover.appendChild(tooltip)

    const showTip = (anchor: HTMLElement, text: string) => {
      const pr = chatPickerPopover.getBoundingClientRect()
      const ar = anchor.getBoundingClientRect()
      tooltip.textContent = text
      tooltip.style.top = `${ar.top - pr.top + ar.height / 2}px`
      tooltip.classList.add('visible')
    }
    const hideTip = () => tooltip.classList.remove('visible')

    // Left vertical agent icon rail
    const rail = document.createElement('div')
    rail.className = 'agent-rail'
    for (const agent of cliAgents) {
      const btn = document.createElement('button')
      btn.className =
        'agent-rail-btn' + (agent.id === selectedAgentId ? ' active' : '') + (!agent.installed ? ' missing' : '')
      btn.innerHTML = AGENT_SVGS[agent.id] ?? agent.bin.slice(0, 2)
      const agentModels = AGENT_MODELS[agent.id] ?? []
      const previewModel =
        agent.id === selectedAgentId
          ? getActiveGroup()?.baseName ?? selectedModel
          : groupModels(agentModels)[0]?.baseName ?? ''
      const tipText = `${agent.label}${previewModel ? ` · ${previewModel}` : ''}${agent.installed ? '' : ' (missing)'}`
      btn.addEventListener('mouseenter', () => showTip(btn, tipText))
      btn.addEventListener('mouseleave', hideTip)
      btn.onclick = async () => {
        hideTip()
        selectedAgentId = agent.id
        const models = AGENT_MODELS[agent.id] ?? []
        selectedModel = models[0]?.id ?? ''
        renderPickerButton()
        renderPickerPopover()
        options.onStateChange?.()
        await refreshModelsForAgent(agent.id)
      }
      rail.appendChild(btn)
    }
    chatPickerPopover.appendChild(rail)

    // Right column: Agent title + mode toggle, search, model list, effort bar
    const rightCol = document.createElement('div')
    rightCol.className = 'agent-right-col'

    const activeAgent = getActiveAgent()
    const colHead = document.createElement('div')
    colHead.className = 'agent-col-header'
    colHead.innerHTML = `<span>${activeAgent.label}</span>`
    const modeChip = document.createElement('button')
    modeChip.className = 'mode-chip'
    modeChip.textContent = executionMode === 'terminal' ? 'Terminal' : 'Canvas'
    modeChip.title = 'Switch between Canvas (.pen) and Orca Terminal handoff'
    modeChip.onclick = () => {
      executionMode = executionMode === 'canvas' ? 'terminal' : 'canvas'
      renderPickerButton()
      renderPickerPopover()
      options.onStateChange?.()
    }
    colHead.appendChild(modeChip)
    rightCol.appendChild(colHead)

    const searchRow = document.createElement('div')
    searchRow.className = 'model-search-row'
    searchRow.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`
    const searchInput = document.createElement('input')
    searchInput.className = 'model-search-input'
    searchInput.placeholder = 'Search models...'
    searchRow.appendChild(searchInput)
    rightCol.appendChild(searchRow)

    const listEl = document.createElement('div')
    listEl.className = 'model-list'
    rightCol.appendChild(listEl)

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
        const resolvedId = g.efforts[selectedEffort] ?? Object.values(g.efforts)[0] ?? g.fallbackId
        const btn = document.createElement('button')
        btn.className = 'model-item' + (isActive ? ' active' : '')
        btn.title = resolvedId
        btn.innerHTML = `<span>${g.baseName}</span><span>${isActive ? '✓' : ''}</span>`
        btn.onclick = () => {
          selectedModel = resolvedId
          renderPickerButton()
          chatPickerPopover.classList.remove('open')
          options.onStateChange?.()
        }
        listEl.appendChild(btn)
      }
    }

    searchInput.addEventListener('input', () => renderItems(searchInput.value))
    renderItems('')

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
        renderPickerButton()
        renderPickerPopover()
        options.onStateChange?.()
      }
      pills.appendChild(btn)
    }
    effortBar.appendChild(pills)
    rightCol.appendChild(effortBar)

    chatPickerPopover.appendChild(rightCol)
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

  chatPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    const willOpen = !chatPickerPopover.classList.contains('open')
    if (willOpen) renderPickerPopover()
    chatPickerPopover.classList.toggle('open', willOpen)
  })

  window.addEventListener('click', () => {
    chatPickerPopover.classList.remove('open')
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

  renderPickerButton()
  void (async () => {
    try {
      const res = (await orca.plugin.request('pen.listAgents')) as { agents?: CliAgentInfo[] }
      if (res?.agents?.length) {
        cliAgents = res.agents
        renderPickerButton()
      }
    } catch {}
    await refreshModelsForAgent(selectedAgentId)
  })()

  return {
    getState: () => ({ agentId: selectedAgentId, model: selectedModel, effort: selectedEffort, executionMode })
  }
}
