// Evaluate this expression in the page at each tested size and state.
// Read-only observations. No network, storage, event dispatch or page changes.
(() => {
  const root = document.documentElement
  const width = root.clientWidth
  const shown = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible'
  const path = el => {
    const parts = []
    for (; el && el !== root; el = el.parentElement) {
      if (el.id) {
        parts.unshift('#' + CSS.escape(el.id))
        break
      }
      const pos = Array.prototype.indexOf.call(el.parentElement.children, el) + 1
      parts.unshift(el.localName + ':nth-child(' + pos + ')')
    }
    return parts.join(' > ') || 'html'
  }
  const findings = []
  const add = (el, issue, px) => findings.push({element: path(el), issue, ...(px ? {px} : {})})
  const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim()
  const overflow = Math.max(0, root.scrollWidth - width)
  const elements = [...document.body.querySelectorAll('*')].filter(shown)
  // A headline may disappear locally without increasing page width.
  const clippedHeading = heading => {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (walker.nextNode()) {
      const text = walker.currentNode
      const parent = text.parentElement
      if (!text.data.trim() || !shown(parent) || parent.closest('[aria-hidden=true],svg')) continue
      range.selectNodeContents(text)
      const fragments = [...range.getClientRects()]
      for (let box = parent; box && box !== root; box = box.parentElement) {
        const mode = getComputedStyle(box).overflowX
        if (mode === 'auto' || mode === 'scroll') break
        if (mode !== 'hidden' && mode !== 'clip') continue
        const bounds = box.getBoundingClientRect()
        if (bounds.width > 1 && fragments.some(r => r.width > 0 &&
            (r.left < bounds.left - 1 || r.right > bounds.right + 1))) return true
      }
    }
    return false
  }
  let level = 0
  for (const el of elements) {
    if (overflow) {
      const {left, right} = el.getBoundingClientRect()
      const excess = Math.ceil(Math.max(-left, right - width))
      if (excess > 0) {
        let ancestor = el.parentElement
        while (ancestor && ancestor !== document.body &&
               getComputedStyle(ancestor).overflowX === 'visible') ancestor = ancestor.parentElement
        if (!ancestor || ancestor === document.body) add(el, 'outside viewport', excess)
      }
    }
    if (el.matches('h1,h2,h3,h4,h5,h6') && !el.closest('[aria-hidden=true]')) {
      const next = Number(el.localName[1])
      if (level && next > level + 1) add(el, 'heading level skipped')
      if (clippedHeading(el)) add(el, 'check clipped heading')
      level = next
    }
    if (el.matches('img') && el.complete && !el.naturalWidth) add(el, 'image unavailable')
    // A single token can split internally even when the document fits.
    if (el.matches('th,td,button,[role=button],[role=cell]') &&
        el.childElementCount === 0 && /^[A-Za-z0-9]{2,16}$/.test(el.textContent.trim())) {
      const range = document.createRange()
      range.selectNodeContents(el)
      const lines = new Set([...range.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top)))
      if (lines.size > 1) add(el, 'check split word or identifier')
    }
    if (!el.matches('button,a[href],[role=button],[role=link]')) continue
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth &&
        ['clip','hidden'].includes(getComputedStyle(el).overflowX)) {
      add(el, 'check clipped control', el.scrollWidth - el.clientWidth)
    }
    const label = el.getAttribute('aria-label')
    if (!label || el.hasAttribute('aria-labelledby')) continue
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const words = []
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement
      if (shown(parent) && !parent.closest('[aria-hidden=true],svg')) words.push(walker.currentNode.data)
    }
    const visible = normalize(words.join(''))
    if (/[\p{Letter}\p{Number}]/u.test(visible) && !normalize(label).includes(visible))
      add(el, 'compare visible text with accessible name')
  }
  return {
    width, overflow,
    focus: document.activeElement === document.body ? null : path(document.activeElement),
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    runningAnimations: document.getAnimations().filter(a => a.playState === 'running').length,
    findings: findings.slice(0, 30),
    omitted: Math.max(0, findings.length - 30)
  }
})()
