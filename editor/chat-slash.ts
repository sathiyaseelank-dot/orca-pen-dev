export interface SlashCommand {
  name: string
  description: string
  argumentHint?: string
  execute?: (arg?: string) => void | Promise<void>
}

export interface SlashMenuOptions {
  popover: HTMLElement
  input: HTMLTextAreaElement
  commands: SlashCommand[]
  onInputChanged: () => void
}

export interface SlashMenuHandle {
  close: () => void
  updateAutocomplete: () => void
  handleKeyDown: (e: KeyboardEvent) => boolean
  findExact: (rawPrompt: string) => SlashCommand | undefined
}

export function createSlashMenu(options: SlashMenuOptions): SlashMenuHandle {
  const { popover, input, commands, onInputChanged } = options
  let selectedSlashIndex = 0
  let currentFilteredCommands: SlashCommand[] = []

  const close = () => {
    popover.classList.remove('open')
    popover.innerHTML = ''
    currentFilteredCommands = []
    selectedSlashIndex = 0
  }

  const selectCommand = async (cmd: SlashCommand) => {
    if (cmd.execute && !cmd.argumentHint) {
      input.value = ''
      input.style.height = 'auto'
      close()
      await cmd.execute()
    } else {
      input.value = `${cmd.name} `
      close()
      input.focus()
      onInputChanged()
    }
  }

  const render = (list: SlashCommand[], activeIdx: number) => {
    currentFilteredCommands = list
    selectedSlashIndex = Math.max(0, Math.min(activeIdx, list.length - 1))
    popover.innerHTML = list
      .map((cmd, i) => {
        const activeClass = i === selectedSlashIndex ? 'active' : ''
        const hint = cmd.argumentHint ? `<span class="slash-item-hint">${cmd.argumentHint}</span>` : ''
        return `
          <button class="slash-item ${activeClass}" data-index="${i}">
            <div>
              <span class="slash-item-name">${cmd.name}</span>
              ${hint}
            </div>
            <span class="slash-item-desc">${cmd.description}</span>
          </button>
        `
      })
      .join('')
    popover.classList.add('open')

    popover.querySelectorAll('.slash-item').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        const idx = Number((btn as HTMLElement).dataset.index)
        const chosen = currentFilteredCommands[idx]
        if (chosen) void selectCommand(chosen)
      })
    })
  }

  const updateAutocomplete = () => {
    const val = input.value
    if (val.startsWith('/') && !val.includes('\n')) {
      const query = val.slice(1).split(' ')[0].toLowerCase()
      const matches = commands.filter(
        (cmd) => cmd.name.slice(1).startsWith(query) || cmd.description.toLowerCase().includes(query)
      )
      if (matches.length > 0) {
        render(matches, 0)
        return
      }
    }
    close()
  }

  const handleKeyDown = (e: KeyboardEvent): boolean => {
    if (!popover.classList.contains('open') || currentFilteredCommands.length === 0) {
      return false
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectedSlashIndex = (selectedSlashIndex + 1) % currentFilteredCommands.length
      render(currentFilteredCommands, selectedSlashIndex)
      return true
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectedSlashIndex = (selectedSlashIndex - 1 + currentFilteredCommands.length) % currentFilteredCommands.length
      render(currentFilteredCommands, selectedSlashIndex)
      return true
    }
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault()
      const chosen = currentFilteredCommands[selectedSlashIndex]
      if (chosen) {
        void selectCommand(chosen)
        return true
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return true
    }
    return false
  }

  return {
    close,
    updateAutocomplete,
    handleKeyDown,
    findExact: (rawPrompt: string) => commands.find((cmd) => cmd.name === rawPrompt)
  }
}
