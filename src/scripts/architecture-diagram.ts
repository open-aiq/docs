// Browser behavior for ArchitectureDiagram.astro: opening, placing and
// closing the card beside each part and trail.

// The card sits a small, easy-to-cross gap from its part, and stays inside
// the figure and the window by these margins.
const GAP = 8
const EDGE = 8
// After the pointer leaves a part, wait this long before closing its card,
// so the pointer can travel to the card (or briefly cross another part).
const LINGER = 320
const SWITCH = 180

for (const fig of document.querySelectorAll<HTMLElement>('[data-arch]')) {
  const hits = [...fig.querySelectorAll<SVGGElement>('.a-hit')]
  const panel = fig.querySelector<HTMLElement>('.a-panel')!
  const cards = [...panel.querySelectorAll<HTMLElement>('.a-card')]

  let owner: SVGGElement | null = null // the part whose card is showing
  let pinned: SVGGElement | null = null // the part whose card stays open
  let pointerType = 'mouse'
  let timer = 0

  const cardOf = (h: SVGGElement) => cards.find((c) => c.dataset.id === h.dataset.id)
  const focusables = () => [...panel.querySelectorAll<HTMLElement>('.a-card.is-active a')]

  // The part's resting box in viewport pixels, grown to its hover size, so
  // the card doesn't shift while the part zooms or floats.
  const boxOf = (h: SVGGElement) => {
    const zoom = h.querySelector<SVGGraphicsElement>('.a-zoom')
    const el = zoom ?? h
    const m = (zoom ? h : el).getScreenCTM()
    if (!m) return h.getBoundingClientRect()
    const b = el.getBBox()
    const k = zoom ? 1.1 : 1
    const cx = b.x + b.width / 2
    const cy = b.y + b.height / 2
    const p = new DOMPoint(cx - (b.width * k) / 2, cy - (b.height * k) / 2).matrixTransform(m)
    const q = new DOMPoint(cx + (b.width * k) / 2, cy + (b.height * k) / 2).matrixTransform(m)
    return new DOMRect(p.x, p.y, q.x - p.x, q.y - p.y)
  }

  // Anchor the card beside its part: to the right, else the left, else
  // below, else above, always kept inside the figure and the window.
  const anchor = (h: SVGGElement) => {
    const r = boxOf(h)
    const fr = fig.getBoundingClientRect()
    const w = panel.offsetWidth
    const ht = panel.offsetHeight
    const minX = Math.max(fr.left, 0) + EDGE
    const maxX = Math.min(fr.right, innerWidth) - EDGE
    const minY = EDGE
    const maxY = innerHeight - EDGE
    const clampX = (x: number) => Math.max(minX, Math.min(x, maxX - w))
    const clampY = (y: number) => Math.max(Math.max(fr.top + EDGE, minY), Math.min(y, maxY - ht))
    const midY = clampY(r.top + r.height / 2 - ht / 2)
    const midX = clampX(r.left + r.width / 2 - w / 2)
    let left: number
    let top: number
    if (r.right + GAP + w <= maxX) [left, top] = [r.right + GAP, midY]
    else if (r.left - GAP - w >= minX) [left, top] = [r.left - GAP - w, midY]
    else if (r.bottom + GAP + ht <= maxY) [left, top] = [midX, r.bottom + GAP]
    else if (r.top - GAP - ht >= minY) [left, top] = [midX, r.top - GAP - ht]
    else [left, top] = [midX, r.bottom + GAP]
    panel.style.left = `${left - fr.left}px`
    panel.style.top = `${top - fr.top}px`
  }

  const show = (h: SVGGElement | null) => {
    clearTimeout(timer)
    owner = h
    fig.classList.toggle('has-active', !!h)
    for (const x of hits) {
      x.classList.toggle('is-active', !!h && x.dataset.id === h.dataset.id)
      x.setAttribute('aria-expanded', String(x === h))
    }
    const card = h && cardOf(h)
    for (const c of cards) c.classList.toggle('is-active', c === card)
    panel.classList.toggle('is-open', !!card)
    if (h) anchor(h)
  }

  const settle = () => show(pinned)
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer)
    timer = window.setTimeout(fn, ms)
  }
  const pin = (h: SVGGElement | null) => {
    pinned = h
    fig.classList.toggle('is-pinned', !!h)
  }

  for (const h of hits) {
    h.addEventListener('pointerdown', (e) => (pointerType = e.pointerType))
    h.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return
      if (owner === h) clearTimeout(timer)
      // Crossing another part on the way to a card shouldn't swap it, so
      // only switch once the pointer rests here for a moment.
      else if (owner) later(() => show(h), SWITCH)
      else show(h)
    })
    h.addEventListener('pointerleave', (e) => {
      // Also drops a switch that hadn't happened yet.
      if (e.pointerType === 'mouse' && owner) later(settle, LINGER)
    })
    h.addEventListener('focus', () => {
      if (h.matches(':focus-visible')) show(h)
    })
    h.addEventListener('blur', (e) => {
      const to = e.relatedTarget as Node | null
      if (to && panel.contains(to)) return
      if (owner === h && !h.matches(':hover')) settle()
    })
    h.addEventListener('click', () => {
      if (pinned === h) {
        pin(null)
        if (pointerType !== 'mouse') show(null)
        return
      }
      pin(h)
      show(h)
    })
    h.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        pointerType = 'keyboard'
        h.dispatchEvent(new MouseEvent('click'))
      } else if (e.key === 'Escape') {
        pin(null)
        show(null)
      } else if (e.key === 'Tab' && !e.shiftKey && owner === h) {
        // Step from a part into its card's links before moving on.
        const first = focusables()[0]
        if (first) {
          e.preventDefault()
          first.focus()
        }
      }
    })
  }

  panel.addEventListener('pointerenter', () => clearTimeout(timer))
  panel.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !panel.contains(document.activeElement)) later(settle, LINGER)
  })
  panel.addEventListener('keydown', (e) => {
    if (!owner) return
    const links = focusables()
    const back = owner
    if (e.key === 'Escape') {
      pin(null)
      show(null)
      back.focus()
    } else if (e.key === 'Tab' && e.shiftKey && document.activeElement === links[0]) {
      e.preventDefault()
      back.focus()
    } else if (e.key === 'Tab' && !e.shiftKey && document.activeElement === links.at(-1)) {
      const next = hits[hits.indexOf(back) + 1]
      if (next) {
        e.preventDefault()
        next.focus()
      }
    }
  })
  panel.addEventListener('focusout', (e) => {
    const to = e.relatedTarget as Node | null
    if (to && (panel.contains(to) || hits.includes(to as SVGGElement))) return
    settle()
  })

  // A tap or click anywhere else closes a card that was kept open.
  document.addEventListener('pointerdown', (e) => {
    if (pinned && !fig.contains(e.target as Node)) {
      pin(null)
      show(null)
    }
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pinned && !fig.contains(document.activeElement)) {
      pin(null)
      show(null)
    }
  })
  addEventListener('resize', () => owner && anchor(owner))

  fig.classList.add('is-ready')
}

export {}
