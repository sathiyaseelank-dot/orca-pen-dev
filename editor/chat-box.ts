import {
  parsePenDocument,
  serializePenDocument,
  mergePreservingExistingScreens,
  buildDocumentOutline,
  type PenDocument,
  type PenNode
} from './pen-model'
import { renderTranscript, statusText, type ChatTurn, type TranscriptUi } from './chat-transcript'
import { createSlashMenu, type SlashCommand } from './chat-slash'
import { createChatPicker } from './chat-picker'
import {
  AGENT_MODELS,
  DEFAULT_AGENTS,
  type CliAgentInfo,
  type EffortLevel,
  type ModelOption
} from './chat-models'

export type { CliAgentInfo, EffortLevel, ModelOption }

export interface ChatBoxOptions {
  mount: HTMLElement
  getDocKey: () => string
  ensureDocKey?: () => Promise<string>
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
  syncSession: () => void
}

export function createChatBox(options: ChatBoxOptions): ChatBoxHandle {
  let cliAgents = [...DEFAULT_AGENTS]
  let selectedAgentId = options.initialState?.agentId || 'claude'
  let executionMode: 'canvas' | 'terminal' = options.initialState?.executionMode || 'canvas'
  let selectedEffort: EffortLevel = options.initialState?.effort || 'medium'
  const initialModels = AGENT_MODELS[selectedAgentId] ?? []
  let selectedModel =
    options.initialState?.model && (initialModels.length === 0 || initialModels.some((m) => m.id === options.initialState?.model))
      ? options.initialState.model
      : initialModels[0]?.id ?? ''
  let modelsLoading = false
  let chatBusy = false
  let turns: ChatTurn[] = []
  let expanded = false
  let chatDocKey = ''
  const ui: TranscriptUi = {
    openTurns: new Set(),
    openGroups: new Set(),
    openThoughts: new Set(),
    onPermissionDecision: (turnId, itemId, decision) => {
      const turn = turns.find((t) => t.id === turnId)
      const item = turn?.items.find((i) => i.id === itemId && i.type === 'permission')
      if (item && item.type === 'permission') {
        item.status = decision === 'allow_once' ? 'allowed' : 'rejected'
        renderHistory()
      }
      void orca.plugin.request('pen.chatPermission', { docKey: chatDocKey, turnId, itemId, decision }).catch(() => {})
    }
  }

  const dock = document.createElement('div')
  dock.className = 'chat-dock'
  dock.innerHTML = `
    <div class="chat-card" id="chat-card">
      <div class="chat-handle-row" id="chat-handle-row" title="Expand / collapse session history">
        <div class="chat-handle-pill"></div>
      </div>
      <div class="chat-history" id="chat-history"></div>
      <div class="chat-input-shell" style="position:relative;">
        <div class="chat-popover slash-commands-popover" id="chat-slash-popover"></div>
        <textarea class="chat-input" id="chat-input" rows="2" placeholder="Describe a design, edit, or type /"></textarea>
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
            <button class="chat-send-btn" id="chat-send" title="Send (Enter)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  `
  options.mount.appendChild(dock)

  const chatCard = dock.querySelector('#chat-card') as HTMLElement
  const chatHandleRow = dock.querySelector('#chat-handle-row') as HTMLElement
  const chatHistoryEl = dock.querySelector('#chat-history') as HTMLElement
  const chatInput = dock.querySelector('#chat-input') as HTMLTextAreaElement
  const chatPickerBtn = dock.querySelector('#chat-picker-btn') as HTMLButtonElement
  const chatPickerIcon = dock.querySelector('#chat-picker-icon') as HTMLElement
  const chatPickerLabel = dock.querySelector('#chat-picker-label') as HTMLElement
  const chatPickerPopover = dock.querySelector('#chat-picker-popover') as HTMLElement
  const chatSlashPopover = dock.querySelector('#chat-slash-popover') as HTMLElement
  const chatSend = dock.querySelector('#chat-send') as HTMLButtonElement

  const syncEffortFromModel = (modelId: string) => {
    const m = modelId.match(/-(low|medium|high|xhigh)$/)
    if (m) selectedEffort = m[1] as EffortLevel
  }
  syncEffortFromModel(selectedModel)

  const picker = createChatPicker({
    pickerBtn: chatPickerBtn,
    pickerIcon: chatPickerIcon,
    pickerLabel: chatPickerLabel,
    pickerPopover: chatPickerPopover,
    getState: () => ({ cliAgents, selectedAgentId, selectedModel, selectedEffort, executionMode }),
    setState: (patch) => {
      if (patch.cliAgents !== undefined) cliAgents = patch.cliAgents
      if (patch.selectedAgentId !== undefined) selectedAgentId = patch.selectedAgentId
      if (patch.selectedModel !== undefined) selectedModel = patch.selectedModel
      if (patch.selectedEffort !== undefined) selectedEffort = patch.selectedEffort
      if (patch.executionMode !== undefined) executionMode = patch.executionMode
    },
    syncEffortFromModel,
    onStateChange: options.onStateChange
  })

  const updateChatSendState = () => {
    chatSend.classList.toggle('ready', chatBusy || chatInput.value.trim().length > 0)
    chatSend.disabled = false
  }

  chatHandleRow.addEventListener('click', () => {
    if (turns.length === 0) return
    expanded = !expanded
    renderHistory()
  })

  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto'
    chatInput.style.height = `${Math.min(110, chatInput.scrollHeight)}px`
    updateChatSendState()
  })

  interface SlashCommand {
    name: string
    description: string
    argumentHint?: string
    execute?: (arg?: string) => void | Promise<void>
  }

  const SLASH_COMMANDS: SlashCommand[] = [
    {
      name: '/clear',
      description: 'Clear chat conversation history',
      execute: async () => {
        if (!chatDocKey && options.ensureDocKey) {
          try { chatDocKey = await options.ensureDocKey() } catch {}
        }
        if (chatDocKey) {
          await orca.plugin.request('pen.chatClear', { docKey: chatDocKey }).catch(() => {})
        }
        turns = []
        expanded = false
        setBusy(false)
        renderHistory()
      }
    },
    {
      name: '/outline',
      description: 'Show canvas hierarchy and node IDs',
      execute: () => {
        const doc = options.getDocument()
        const outlineText = buildDocumentOutline(doc, 3)
        const turn: ChatTurn = {
          id: `local-${Date.now()}`,
          prompt: '/outline',
          agentId: selectedAgentId,
          model: selectedModel,
          startedAt: Date.now(),
          endedAt: Date.now(),
          status: 'done',
          items: [
            {
              type: 'text',
              id: `item-${Date.now()}`,
              text: `**Canvas Hierarchy**:\n\`\`\`text\n${outlineText}\n\`\`\``
            }
          ]
        }
        upsertTurn(turn)
      }
    },
    {
      name: '/help',
      description: 'List available commands and shortcuts',
      execute: () => {
        const helpContent = [
          '### Available Slash Commands',
          '- `/clear` - Clear conversation history and reset chat transcript',
          '- `/outline` - Display canvas screen hierarchy, node IDs, and sizes',
          '- `/model` - Open agent and model selector popover',
          '- `/pen-design <request>` - Send prompt with strict screen-preservation rules',
          '- `/reset` - Re-sync conversation and state from worker',
          '- `/help` - Show this commands reference',
          '',
          '### Canvas Shortcuts & Tips',
          '- `@selected` or click `+` - Mention the selected canvas element',
          '- Type `/` - Open the slash commands menu',
          '- `Enter` - Send message, `Shift + Enter` - New line'
        ].join('\n')
        const turn: ChatTurn = {
          id: `local-${Date.now()}`,
          prompt: '/help',
          agentId: selectedAgentId,
          model: selectedModel,
          startedAt: Date.now(),
          endedAt: Date.now(),
          status: 'done',
          items: [{ type: 'text', id: `item-${Date.now()}`, text: helpContent }]
        }
        upsertTurn(turn)
      }
    },
    {
      name: '/model',
      description: 'Open agent and model selector',
      execute: () => {
        chatPickerBtn.click()
      }
    },
    {
      name: '/reset',
      description: 'Re-sync session state from worker',
      execute: async () => {
        setBusy(false)
        await refreshFromWorker()
      }
    },
    {
      name: '/pen-design',
      description: 'Design UI screens or components',
      argumentHint: '<prompt>'
    }
  ]

  const slashMenu = createSlashMenu({
    popover: chatSlashPopover,
    input: chatInput,
    commands: SLASH_COMMANDS,
    onInputChanged: () => updateChatSendState()
  })

  chatInput.addEventListener('input', () => {
    updateChatSendState()
    slashMenu.updateAutocomplete()
  })

  window.addEventListener('click', () => {
    chatPickerPopover.classList.remove('open')
    slashMenu.close()
  })

  dock.querySelector('#chat-attach-btn')!.addEventListener('click', () => {
    const node = options.getSelectedNode()
    const mention = node ? `@${node.name || node.id} ` : '@selected '
    chatInput.value = `${chatInput.value}${mention}`
    chatInput.focus()
    updateChatSendState()
  })

  const SEND_ICON = chatSend.innerHTML
  const STOP_ICON =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>'

  const renderHistory = () => {
    chatCard.classList.toggle('expanded', expanded && turns.length > 0)
    renderTranscript(chatHistoryEl, turns, ui, renderHistory)
  }

  const setBusy = (busy: boolean) => {
    chatBusy = busy
    chatSend.innerHTML = busy ? STOP_ICON : SEND_ICON
    chatSend.title = busy ? 'Stop' : 'Send (Enter)'
    chatSend.classList.toggle('stop', busy)
    chatSend.classList.toggle('ready', busy || chatInput.value.trim().length > 0)
    chatSend.disabled = false
  }

  // Tick the "Working for Xs" label without re-rendering everything.
  window.setInterval(() => {
    const running = turns.find((t) => t.status === 'running')
    if (!running) return
    const label = chatHistoryEl.querySelector(`.oc-status[data-turn="${running.id}"] .oc-status-text`)
    if (label) label.textContent = statusText(running)
  }, 1000)

  const applyDoc = (turnId: string, documentJson: string, ack: boolean) => {
    const parsed = parsePenDocument(documentJson)
    if (parsed.ok) {
      const current = options.getDocument()
      const merged = mergePreservingExistingScreens(current, parsed.doc, options.getSelectedNode()?.id)
      options.onApplyDocument(merged)
    }
    if (ack) void orca.plugin.request('pen.chatAckDoc', { docKey: chatDocKey, turnId }).catch(() => {})
  }

  const upsertTurn = (turn: ChatTurn) => {
    const i = turns.findIndex((t) => t.id === turn.id)
    if (i >= 0) turns[i] = turn
    else turns.push(turn)
    expanded = true
    setBusy(turns.some((t) => t.status === 'running'))
    renderHistory()
  }

  // The worker owns the transcript; pull it whenever this editor (re)mounts or becomes visible.
  const refreshFromWorker = async () => {
    if (!chatDocKey) return
    try {
      const res = (await orca.plugin.request('pen.chatState', { docKey: chatDocKey })) as {
        turns?: Array<ChatTurn & { pendingDoc?: string }>
      }
      turns = (res?.turns ?? []).map(({ pendingDoc, ...t }) => {
        if (pendingDoc) applyDoc(t.id, pendingDoc, t.status !== 'running')
        return t
      })
      if (turns.length && turns.some((t) => t.status === 'running')) expanded = true
      setBusy(turns.some((t) => t.status === 'running'))
      renderHistory()
    } catch {}
  }

  orca.plugin.on('pen.chatTurn', (payload) => {
    const data = payload as { docKey?: string; turn?: ChatTurn }
    if (!data?.turn || data.docKey !== chatDocKey) return
    upsertTurn(data.turn)
  })

  orca.plugin.on('pen.chatDoc', (payload) => {
    const data = payload as { docKey?: string; turnId?: string; documentJson?: string }
    if (data?.docKey !== chatDocKey || !data.turnId || !data.documentJson) return
    const turn = turns.find((t) => t.id === data.turnId)
    applyDoc(data.turnId, data.documentJson, Boolean(turn && turn.status !== 'running'))
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshFromWorker()
  })
  window.addEventListener('focus', () => void refreshFromWorker())

  const buildPrompt = (rawPrompt: string): string => {
    const node = options.getSelectedNode()
    const selectionContext = node
      ? `Selected element: id="${node.id}", name="${node.name ?? ''}", type="${node.type}"`
      : 'No specific element selected'

    return [
      rawPrompt,
      '',
      selectionContext,
      '',
      'CRITICAL RULES:',
      '- Keep all existing top-level screens and frames. Do NOT drop or erase existing screens (e.g. Login Screen).',
      '- When adding or editing an element inside a screen, keep all sibling elements intact.',
      '- PREFER using surgical pen-dev MCP tools (get_document_outline, insert_element, patch_node, etc.) rather than full rewrites.'
    ].join('\n')
  }

  const sendChatPrompt = async () => {
    let rawPrompt = chatInput.value.trim()
    if (!rawPrompt) return

    slashMenu.close()

    // 1. Exact match for slash commands without arguments — runs even if chat was busy/stuck!
    const exactCmd = slashMenu.findExact(rawPrompt)
    if (exactCmd && exactCmd.execute) {
      chatInput.value = ''
      chatInput.style.height = 'auto'
      await exactCmd.execute()
      return
    }

    if (chatBusy) return

    if (options.isReadOnly()) {
      const turn: ChatTurn = {
        id: `local-${Date.now()}`,
        prompt: rawPrompt,
        agentId: selectedAgentId,
        model: selectedModel,
        startedAt: Date.now(),
        endedAt: Date.now(),
        status: 'error',
        error: 'Cannot edit: document is open in read-only mode.',
        items: []
      }
      upsertTurn(turn)
      return
    }

    // 2. Command with arguments
    if (rawPrompt.startsWith('/pen-design ')) {
      rawPrompt = rawPrompt.slice('/pen-design '.length).trim()
      if (!rawPrompt) return
    } else if (rawPrompt.startsWith('/') && !rawPrompt.includes(' ')) {
      const turn: ChatTurn = {
        id: `local-${Date.now()}`,
        prompt: rawPrompt,
        agentId: selectedAgentId,
        model: selectedModel,
        startedAt: Date.now(),
        endedAt: Date.now(),
        status: 'error',
        error: `Unknown command "${rawPrompt}". Type /help for available commands.`,
        items: []
      }
      upsertTurn(turn)
      chatInput.value = ''
      chatInput.style.height = 'auto'
      return
    }

    const agent = cliAgents.find((a) => a.id === selectedAgentId) ?? cliAgents[0]
    chatInput.value = ''
    chatInput.style.height = 'auto'

    if (executionMode === 'terminal') {
      try {
        const res = (await orca.plugin.request('pen.launchTerminalAgent', { agent: agent.bin, prompt: buildPrompt(rawPrompt) })) as {
          ok: boolean
          error?: string
        }
        if (!res?.ok) {
          chatInput.value = rawPrompt
          const turn: ChatTurn = {
            id: `local-${Date.now()}`,
            prompt: rawPrompt,
            agentId: selectedAgentId,
            model: selectedModel,
            startedAt: Date.now(),
            endedAt: Date.now(),
            status: 'error',
            error: res?.error || 'Failed to launch terminal agent in Orca.',
            items: []
          }
          upsertTurn(turn)
        }
      } catch (err) {
        chatInput.value = rawPrompt
        const turn: ChatTurn = {
          id: `local-${Date.now()}`,
          prompt: rawPrompt,
          agentId: selectedAgentId,
          model: selectedModel,
          startedAt: Date.now(),
          endedAt: Date.now(),
          status: 'error',
          error: err instanceof Error ? err.message : 'Terminal launch failed',
          items: []
        }
        upsertTurn(turn)
      }
      return
    }

    setBusy(true)
    try {
      if (options.ensureDocKey) chatDocKey = await options.ensureDocKey()

      const docText = serializePenDocument(options.getDocument())
      let uploadId: string | undefined
      let directJson: string | undefined = docText

      // Orca frame request payload cap is 65KB; chunk anything over 25KB
      const CHUNK_SIZE = 25000
      if (docText.length > CHUNK_SIZE) {
        uploadId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        directJson = undefined
        const total = Math.ceil(docText.length / CHUNK_SIZE)
        for (let i = 0; i < total; i++) {
          const chunk = docText.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
          await orca.plugin.request('pen.chatUploadChunk', { uploadId, index: i, total, chunk })
        }
      }

      const sendPayload: Record<string, unknown> = {
        docKey: chatDocKey,
        prompt: buildPrompt(rawPrompt),
        agentId: agent.id,
        model: selectedModel
      }
      if (directJson !== undefined) sendPayload.documentJson = directJson
      if (uploadId !== undefined) sendPayload.uploadId = uploadId

      const res = (await orca.plugin.request(
        'pen.chatSend',
        JSON.parse(JSON.stringify(sendPayload))
      )) as { ok: boolean; error?: string }
      if (!res?.ok) {
        setBusy(false)
        chatInput.value = rawPrompt
        const turn: ChatTurn = {
          id: `local-${Date.now()}`,
          prompt: rawPrompt,
          agentId: selectedAgentId,
          model: selectedModel,
          startedAt: Date.now(),
          endedAt: Date.now(),
          status: 'error',
          error: res?.error || 'Agent request was not accepted by worker.',
          items: []
        }
        upsertTurn(turn)
        await refreshFromWorker()
      }
    } catch (err) {
      chatInput.value = rawPrompt
      setBusy(false)
      const turn: ChatTurn = {
        id: `local-${Date.now()}`,
        prompt: rawPrompt,
        agentId: selectedAgentId,
        model: selectedModel,
        startedAt: Date.now(),
        endedAt: Date.now(),
        status: 'error',
        error: err instanceof Error ? err.message : 'Communication error with plugin worker',
        items: []
      }
      upsertTurn(turn)
    }
  }

  const syncSession = () => {
    chatDocKey = options.getDocKey()
    void refreshFromWorker()
  }

  chatSend.addEventListener('click', () => {
    if (chatBusy) void orca.plugin.request('pen.chatCancel', { docKey: chatDocKey }).catch(() => {})
    else void sendChatPrompt()
  })
  chatInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    if (slashMenu.handleKeyDown(e)) return

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendChatPrompt()
    }
  })

  picker.renderButton()
  void (async () => {
    await picker.refreshInstalledAgents()
    await picker.refreshModelsForAgent(selectedAgentId)
  })()

  return {
    getState: () => ({ agentId: selectedAgentId, model: selectedModel, effort: selectedEffort, executionMode }),
    syncSession
  }
}
