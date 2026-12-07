/* Page behavior: the theme switch, the command boxes, the extra compatibility chips. */
(() => {
  // ── Theme: Blueprint → Light → Dark ───────────────────────
  const root = document.documentElement
  const cycle = document.querySelector('[data-theme-cycle]')
  const themes = { blue: 'Blueprint', light: 'Light', dark: 'Dark' }
  const modes = Object.keys(themes)

  const savedTheme = () => {
    try {
      const saved = localStorage.getItem('grid.theme')
      return modes.includes(saved) ? saved : 'blue'
    } catch {
      return 'blue'
    }
  }

  const applyTheme = (mode) => {
    if (mode === 'blue') delete root.dataset.theme
    else root.dataset.theme = mode
    const label = cycle?.querySelector('[data-mode]')
    if (label) label.textContent = themes[mode]
    try {
      if (mode === 'blue') localStorage.removeItem('grid.theme')
      else localStorage.setItem('grid.theme', mode)
    } catch {
      // The theme still applies; it just won't be remembered.
    }
  }

  let theme = savedTheme()
  applyTheme(theme)
  cycle?.addEventListener('click', () => {
    theme = modes[(modes.indexOf(theme) + 1) % modes.length]
    applyTheme(theme)
  })

  // ── Command boxes: pick a tab, click to copy ───────────────
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Older browsers and pages without clipboard access.
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;opacity:0'
      document.body.append(area)
      area.select()
      const done = document.execCommand('copy')
      area.remove()
      return done
    }
  }

  for (const box of document.querySelectorAll('.install-box')) {
    const tabs = [...box.querySelectorAll('.pm')]
    const text = box.querySelector('[data-cmd-text]')
    const copyButton = box.querySelector('[data-copy]')
    const hint = box.querySelector('[data-copy-hint]')
    const prompt = box.querySelector('.prompt')
    const note = box.querySelector('[data-cmd-note]')

    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        for (const other of tabs) other.setAttribute('aria-pressed', String(other === tab))
        if (text) text.textContent = tab.dataset.cmd
        // Some agents take a settings file, not a command: no $, and a line on where it goes.
        if (prompt) prompt.hidden = tab.dataset.prompt === ''
        if (note) {
          note.textContent = tab.dataset.note ?? ''
          note.hidden = !tab.dataset.note
        }
      })
    }

    let resetHint = 0
    copyButton?.addEventListener('click', async () => {
      const done = await copy(text?.textContent ?? '')
      if (!hint) return
      hint.textContent = done ? 'Copied' : 'Select and copy'
      copyButton.toggleAttribute('data-copied', done)
      clearTimeout(resetHint)
      resetHint = setTimeout(() => {
        hint.textContent = 'Copy'
        copyButton.removeAttribute('data-copied')
      }, 1600)
    })
  }

  // ── Compatibility: show the export formats ─────────────────
  const more = document.querySelector('[data-more]')
  more?.addEventListener('click', () => {
    for (const chip of document.querySelectorAll('.tool.extra')) chip.hidden = false
    more.hidden = true
  })

  // ── Agent page: copy the whole llms.txt ────────────────────
  for (const actions of document.querySelectorAll('[data-copy-file]')) {
    const button = document.createElement('button')
    button.type = 'button'
    const hint = document.createElement('span')
    hint.setAttribute('aria-live', 'polite')
    hint.textContent = 'Copy'
    button.append(hint)
    actions.append(button)
    let resetHint = 0
    button.addEventListener('click', async () => {
      let done = false
      try {
        const response = await fetch(actions.dataset.copyFile)
        if (response.ok) done = await copy(await response.text())
      } catch {
        // Opened from disk or offline: the Raw link still works.
      }
      if (!hint) return
      hint.textContent = done ? 'Copied' : 'Open Raw'
      button.toggleAttribute('data-copied', done)
      clearTimeout(resetHint)
      resetHint = setTimeout(() => {
        hint.textContent = 'Copy'
        button.removeAttribute('data-copied')
      }, 1600)
    })
  }

  // ── GitHub link: the repository's live star count ─────────
  // The page shows the owner's name until GitHub answers, and keeps it if GitHub doesn't.
  const tails = document.querySelectorAll('a[href="https://github.com/gridsh/grid-aec"] .tail')
  if (tails.length) {
    fetch('https://api.github.com/repos/gridsh/grid-aec')
      .then((response) => (response.ok ? response.json() : null))
      .then((repo) => {
        const stars = repo?.stargazers_count
        if (typeof stars !== 'number') return
        const count =
          stars >= 1000 ? `${(stars / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(stars)
        for (const tail of tails) {
          tail.textContent = `${count} ${stars === 1 ? 'star' : 'stars'}`
          tail.title = `${stars} ${stars === 1 ? 'star' : 'stars'} on GitHub`
        }
      })
      .catch(() => {
        // Offline or rate-limited: the owner's name stays.
      })
  }
})()
