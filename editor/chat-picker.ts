import {
  AGENT_MODEL_ERRORS,
  AGENT_MODELS,
  AGENT_SVGS,
  EFFORT_LABELS,
  groupModels,
  saveCachedModels,
  type CliAgentInfo,
  type EffortLevel,
  type GroupedModel,
  type ModelOption
} from './chat-models'

export interface ChatPickerOptions {
  pickerBtn: HTMLButtonElement
  pickerIcon: HTMLElement
  pickerLabel: HTMLElement
  pickerPopover: HTMLElement
  getState: () => {
    cliAgents: CliAgentInfo[]
    selectedAgentId: string
    selectedModel: string
    selectedEffort: EffortLevel
    executionMode: 'canvas' | 'terminal'
  }
  setState: (patch: {
    cliAgents?: CliAgentInfo[]
    selectedAgentId?: string
    selectedModel?: string
    selectedEffort?: EffortLevel
    executionMode?: 'canvas' | 'terminal'
  }) => void
  syncEffortFromModel: (modelId: string) => void
  onStateChange?: () => void
}

export interface ChatPickerHandle {
  renderButton: () => void
  refreshModelsForAgent: (agentId: string, force?: boolean) => Promise<void>
  refreshInstalledAgents: () => Promise<void>
  close: () => void
}

export function createChatPicker(options: ChatPickerOptions): ChatPickerHandle {
  const { pickerBtn, pickerIcon, pickerLabel, pickerPopover, getState, setState, syncEffortFromModel, onStateChange } = options
  let modelsLoading = false

  const getActiveAgent = (): CliAgentInfo => {
    const { cliAgents, selectedAgentId } = getState()
    return cliAgents.find((a) => a.id === selectedAgentId) ?? cliAgents[0]
  }

  const getActiveGroup = (): GroupedModel | undefined => {
    const { selectedAgentId, selectedModel } = getState()
    const groups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    return groups.find((g) => g.fallbackId === selectedModel || Object.values(g.efforts).includes(selectedModel)) ?? groups[0]
  }

  const renderButton = () => {
    const { selectedModel, selectedEffort, executionMode } = getState()
    const agent = getActiveAgent()
    const group = getActiveGroup()
    const modelText = modelsLoading ? 'Loading…' : group ? group.baseName : selectedModel || 'Select model'
    const effortShort = EFFORT_LABELS.find((e) => e.key === selectedEffort)?.short ?? 'Med'
    const hasEfforts = group ? Object.keys(group.efforts).length > 0 : false
    const modeTag = executionMode === 'terminal' ? ' (Term)' : ''
    const iconSvg = AGENT_SVGS[agent.id] ?? ''
    pickerIcon.innerHTML =
      `<span style="display:inline-flex;flex-direction:column;align-items:center;line-height:1;gap:1px;">` +
      iconSvg +
      (hasEfforts && !modelsLoading
        ? `<span style="font-size:8.5px;font-weight:600;opacity:0.65;letter-spacing:0.01em;">${effortShort}</span>`
        : '') +
      `</span>`
    pickerLabel.innerHTML = `<span style="opacity:0.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;">${modelText}${modeTag}</span>`
    pickerBtn.title = `${agent.label}${modeTag} · ${modelText}${hasEfforts && !modelsLoading ? ` (${effortShort})` : ''}`
  }

  const refreshModelsForAgent = async (agentId: string, force = false) => {
    if (!force && AGENT_MODELS[agentId]?.length) return
    modelsLoading = true
    delete AGENT_MODEL_ERRORS[agentId]
    if (getState().selectedAgentId === agentId) {
      renderButton()
      if (pickerPopover.classList.contains('open')) renderPopover()
    }
    try {
      const res = (await orca.plugin.request('pen.listModels', { agentId, force })) as {
        models?: ModelOption[]
        error?: string
      }
      const models = res?.models ?? []
      AGENT_MODELS[agentId] = models
      if (models.length > 0) {
        saveCachedModels(AGENT_MODELS)
      }
      if (res?.error) AGENT_MODEL_ERRORS[agentId] = res.error
      const { selectedAgentId, selectedModel } = getState()
      if (selectedAgentId === agentId) {
        const list = AGENT_MODELS[agentId]
        if (list.length > 0 && !list.some((m) => m.id === selectedModel)) {
          setState({ selectedModel: list[0].id })
          syncEffortFromModel(list[0].id)
          onStateChange?.()
        } else if (list.length === 0) {
          setState({ selectedModel: '' })
        }
      }
    } catch (err) {
      AGENT_MODELS[agentId] = []
      AGENT_MODEL_ERRORS[agentId] = err instanceof Error ? err.message : 'Failed to load models'
    } finally {
      modelsLoading = false
      if (getState().selectedAgentId === agentId) {
        renderButton()
        if (pickerPopover.classList.contains('open')) renderPopover()
      }
    }
  }

  const renderPopover = () => {
    const { cliAgents, selectedAgentId, selectedModel, selectedEffort, executionMode } = getState()
    pickerPopover.innerHTML = ''
    pickerPopover.onclick = (e) => e.stopPropagation()

    const tooltip = document.createElement('div')
    tooltip.className = 'rail-tooltip'
    pickerPopover.appendChild(tooltip)

    const showTip = (anchor: HTMLElement, text: string) => {
      const pr = pickerPopover.getBoundingClientRect()
      const ar = anchor.getBoundingClientRect()
      tooltip.textContent = text
      tooltip.style.top = `${ar.top - pr.top + ar.height / 2}px`
      tooltip.classList.add('visible')
    }
    const hideTip = () => tooltip.classList.remove('visible')

    const rail = document.createElement('div')
    rail.className = 'agent-rail'
    for (const agent of cliAgents.filter((a) => a.installed)) {
      const btn = document.createElement('button')
      btn.className = 'agent-rail-btn' + (agent.id === selectedAgentId ? ' active' : '')
      btn.innerHTML = AGENT_SVGS[agent.id] ?? agent.bin.slice(0, 2)
      const agentModels = AGENT_MODELS[agent.id] ?? []
      const previewModel =
        agent.id === selectedAgentId
          ? getActiveGroup()?.baseName ?? selectedModel
          : groupModels(agentModels)[0]?.baseName ?? ''
      const tipText = `${agent.label}${previewModel ? ` · ${previewModel}` : ''}`
      btn.addEventListener('mouseenter', () => showTip(btn, tipText))
      btn.addEventListener('mouseleave', hideTip)
      btn.onclick = async () => {
        hideTip()
        const models = AGENT_MODELS[agent.id] ?? []
        const nextModel = models[0]?.id ?? ''
        setState({ selectedAgentId: agent.id, selectedModel: nextModel })
        syncEffortFromModel(nextModel)
        renderButton()
        renderPopover()
        onStateChange?.()
        await refreshModelsForAgent(agent.id, false)
      }
      rail.appendChild(btn)
    }
    pickerPopover.appendChild(rail)

    const rightCol = document.createElement('div')
    rightCol.className = 'agent-right-col'

    const activeAgent = getActiveAgent()
    const colHead = document.createElement('div')
    colHead.className = 'agent-col-header'
    colHead.innerHTML = `<span>${activeAgent.label}</span>`
    const modeChip = document.createElement('button')
    modeChip.className = 'mode-chip'
    modeChip.textContent = executionMode === 'terminal' ? 'Terminal' : 'Canvas'
    modeChip.onclick = () => {
      setState({ executionMode: executionMode === 'canvas' ? 'terminal' : 'canvas' })
      renderButton()
      renderPopover()
      onStateChange?.()
    }
    colHead.appendChild(modeChip)
    rightCol.appendChild(colHead)

    const searchRow = document.createElement('div')
    searchRow.className = 'model-search-row'
    searchRow.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`
    const searchInput = document.createElement('input')
    searchInput.className = 'model-search-input'
    searchInput.placeholder = `Search ${activeAgent.label} models...`
    const refreshBtn = document.createElement('button')
    refreshBtn.className = 'icon-btn-sm'
    refreshBtn.title = 'Refresh models'
    refreshBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`
    refreshBtn.onclick = () => void refreshModelsForAgent(selectedAgentId, true)
    searchRow.append(searchInput, refreshBtn)
    rightCol.appendChild(searchRow)

    const listEl = document.createElement('div')
    listEl.className = 'model-list'
    rightCol.appendChild(listEl)

    const allGroups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    const renderItems = (query: string) => {
      listEl.innerHTML = ''
      if (modelsLoading) {
        listEl.innerHTML = `<div style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:24px 10px;font-size:12.5px;opacity:0.65;"><span class="chat-spinner visible"></span><span>Loading models…</span></div>`
        return
      }
      const q = query.trim().toLowerCase()
      const filtered = q ? allGroups.filter((g) => g.baseName.toLowerCase().includes(q)) : allGroups
      if (filtered.length === 0) {
        const errText = AGENT_MODEL_ERRORS[selectedAgentId]
        listEl.innerHTML = `<div style="padding:18px 10px;font-size:12.5px;opacity:0.6;text-align:center;">${errText ? errText.slice(0, 120) : 'No available models'}</div>`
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
          setState({ selectedModel: resolvedId })
          syncEffortFromModel(resolvedId)
          renderButton()
          pickerPopover.classList.remove('open')
          onStateChange?.()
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
        const g = getActiveGroup()
        setState({
          selectedEffort: key,
          ...(g?.efforts[key] ? { selectedModel: g.efforts[key]! } : {})
        })
        renderButton()
        renderPopover()
        onStateChange?.()
      }
      pills.appendChild(btn)
    }
    effortBar.appendChild(pills)
    rightCol.appendChild(effortBar)

    pickerPopover.appendChild(rightCol)
    requestAnimationFrame(() => searchInput.focus())
  }

  const refreshInstalledAgents = async () => {
    try {
      const res = (await orca.plugin.request('pen.listAgents')) as { agents?: CliAgentInfo[] }
      if (res?.agents?.length) {
        const installed = res.agents.filter((a) => a.installed)
        if (installed.length > 0) {
          const { cliAgents, selectedAgentId } = getState()
          const prevIds = cliAgents.map((a) => a.id).join(',')
          const nextIds = installed.map((a) => a.id).join(',')
          let nextAgentId = selectedAgentId
          let nextModel: string | undefined
          if (!installed.some((a) => a.id === selectedAgentId)) {
            nextAgentId = installed[0].id
            nextModel = AGENT_MODELS[nextAgentId]?.[0]?.id ?? ''
          }
          setState({
            cliAgents: installed,
            selectedAgentId: nextAgentId,
            ...(nextModel !== undefined ? { selectedModel: nextModel } : {})
          })
          if (prevIds !== nextIds) {
            renderButton()
            if (pickerPopover.classList.contains('open')) renderPopover()
          }
        }
      }
    } catch {}
  }

  pickerBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    const willOpen = !pickerPopover.classList.contains('open')
    if (willOpen) {
      renderPopover()
      void refreshInstalledAgents()
    }
    pickerPopover.classList.toggle('open', willOpen)
  })

  window.addEventListener('focus', () => {
    void refreshInstalledAgents()
  })

  return {
    renderButton,
    refreshModelsForAgent,
    refreshInstalledAgents,
    close: () => pickerPopover.classList.remove('open')
  }
}
