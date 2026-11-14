/* Page behavior: the theme switch, the command boxes, the extra compatibility chips. */
(() => {
  // ── Theme: Light → Blueprint → Dark ───────────────────────
  const root = document.documentElement
  const cycle = document.querySelector('[data-theme-cycle]')
  const themes = { light: 'Light', blue: 'Blueprint', dark: 'Dark' }
  const modes = Object.keys(themes)

  const savedTheme = () => {
    try {
      const saved = localStorage.getItem('grid.theme')
      return modes.includes(saved) ? saved : 'light'
    } catch {
      return 'light'
    }
  }

  const applyTheme = (mode) => {
    if (mode === 'light') delete root.dataset.theme
    else root.dataset.theme = mode
    const label = cycle?.querySelector('[data-mode]')
    if (label) label.textContent = themes[mode]
    try {
      if (mode === 'light') localStorage.removeItem('grid.theme')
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

    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        for (const other of tabs) other.setAttribute('aria-pressed', String(other === tab))
        if (text) text.textContent = tab.dataset.cmd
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

})()
