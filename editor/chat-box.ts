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
    '<svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#D97757" fill-rule="nonzero" d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/></svg>',
  codex:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" xmlns="http://www.w3.org/2000/svg"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>',
  agy:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="agyG" x1="4" y1="20" x2="20" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B82F6"/><stop offset="45%" stop-color="#22C55E"/><stop offset="75%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#EF4444"/></linearGradient></defs><path d="M5 20C8.5 13 10.2 4 12 4s3.5 9 7 16c-1.8 0-3.2-2.2-7-2.2S6.8 20 5 20Z" fill="url(#agyG)"/></svg>',
  copilot:
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M7.998 15.035c-4.562 0-7.873-2.914-7.998-3.749V9.338c.085-.628.677-1.686 1.588-2.065.013-.07.024-.143.036-.218.029-.183.06-.384.126-.612-.201-.508-.254-1.084-.254-1.656 0-.87.128-1.769.693-2.484.579-.733 1.494-1.124 2.724-1.261 1.206-.134 2.262.034 2.944.765.05.053.096.108.139.165.044-.057.094-.112.143-.165.682-.731 1.738-.899 2.944-.765 1.23.137 2.145.528 2.724 1.261.566.715.693 1.614.693 2.484 0 .572-.053 1.148-.254 1.656.066.228.098.429.126.612.012.076.024.148.037.218.924.385 1.522 1.471 1.591 2.095v1.872c0 .766-3.351 3.795-8.002 3.795Zm0-1.485c2.28 0 4.584-1.11 5.002-1.433V7.862l-.023-.116c-.49.21-1.075.291-1.727.291-1.146 0-2.059-.327-2.71-.991A3.222 3.222 0 0 1 8 6.303a3.24 3.24 0 0 1-.544.743c-.65.664-1.563.991-2.71.991-.652 0-1.236-.081-1.727-.291l-.023.116v4.255c.419.323 2.722 1.433 5.002 1.433ZM6.762 2.83c-.193-.206-.637-.413-1.682-.297-1.019.113-1.479.404-1.713.7-.247.312-.369.789-.369 1.554 0 .793.129 1.171.308 1.371.162.181.519.379 1.442.379.853 0 1.339-.235 1.638-.54.315-.322.527-.827.617-1.553.117-.935-.037-1.395-.241-1.614Zm4.155-.297c-1.044-.116-1.488.091-1.681.297-.204.219-.359.679-.242 1.614.091.726.303 1.231.618 1.553.299.305.784.54 1.638.54.922 0 1.28-.198 1.442-.379.179-.2.308-.578.308-1.371 0-.765-.123-1.242-.37-1.554-.233-.296-.693-.587-1.713-.7Z"/><path d="M6.25 9.037a.75.75 0 0 1 .75.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 .75-.75Zm4.25.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 1.5 0Z"/></svg>',
  gemini:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2c1.2 5.2 4.8 8.8 10 10-5.2 1.2-8.8 4.8-10 10-1.2-5.2-4.8-8.8-10-10 5.2-1.2 8.8-4.8 10-10Z" fill="#4F46E5"/></svg>',
  opencode:
    '<svg width="16" height="16" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M320 224V352H192V224H320Z" fill="currentColor" fill-opacity="0.28"/><path fill-rule="evenodd" clip-rule="evenodd" d="M384 416H128V96H384V416ZM320 160H192V352H320V160Z" fill="currentColor"/></svg>',
  cursor:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>'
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
