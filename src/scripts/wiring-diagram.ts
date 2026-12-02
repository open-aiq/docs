// Browser behavior for WiringDiagram.astro: the view tabs and release badges,
// each view's own buttons (breadboard or wired directly; the PCB's angle, top,
// bottom and copper), the card that floats beside a part, and the zoomable
// image viewer.

const KEY = 'oa-wiring-layout'
const DIRECT = 'oa-wiring-direct'
const PCB_VIEW = 'oa-wiring-pcb-view'
type Layout = 'breadboard' | 'schematic' | 'pcb'

// The floating card sits a small, easy-to-cross gap from its part and stays
// inside the figure and the window (as in architecture-diagram.ts).
const GAP = 8
const EDGE = 8
const LINGER = 320
const SWITCH = 180

const store = {
  get(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {}
  },
}

for (const fig of document.querySelectorAll<HTMLElement>('[data-wiring]')) {
  const tabs = [...fig.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const layouts = tabs.map((t) => t.dataset.layout as Layout)
  const scenes = [...fig.querySelectorAll<HTMLElement>('.w-scene')]
  const badges = [...fig.querySelectorAll<HTMLElement>('.w-badge')]
  const viewGroups = [...fig.querySelectorAll<HTMLElement>('.w-views')]
  const overviews = [...fig.querySelectorAll<HTMLElement>('.w-caption .w-card')]
  const panel = fig.querySelector<HTMLElement>('.w-panel')!
  const cards = [...panel.querySelectorAll<HTMLElement>('.w-card')]
  const hits = [...fig.querySelectorAll<SVGGElement>('.w-hit')]
  const bbScene = fig.querySelector<HTMLElement>('#wd-scene-breadboard')!
  const bbSvg = bbScene.querySelector('svg')!

  const saved = store.get(KEY)?.replace('proto2', 'pcb') as Layout | undefined
  let layout: Layout = saved && layouts.includes(saved) ? saved : 'breadboard'

  // ---------- Highlight and the floating card ----------
  let owner: SVGGElement | null = null // the part whose card is showing
  let pinned: SVGGElement | null = null // the part whose card stays open
  let pointerType = 'mouse'
  let timer = 0

  const cardOf = (h: SVGGElement) => cards.find((c) => c.dataset.id === h.dataset.id)
  const focusables = () => [...panel.querySelectorAll<HTMLElement>('.w-card.is-active a')]

  // Beside the part: to the right, else the left, else below, else above.
  const anchor = (h: SVGGElement) => {
    const r = h.getBoundingClientRect()
    const fr = fig.getBoundingClientRect()
    const w = panel.offsetWidth
    const ht = panel.offsetHeight
    const minX = Math.max(fr.left, 0) + EDGE
    const maxX = Math.min(fr.right, innerWidth) - EDGE
    const minY = Math.max(fr.top, 0) + EDGE
    const maxY = innerHeight - EDGE
    const clampX = (x: number) => Math.max(minX, Math.min(x, maxX - w))
    const clampY = (y: number) => Math.max(minY, Math.min(y, maxY - ht))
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

  // Light up a part or wire with everything it touches, dim the rest and
  // open its card. The bare breadboard opens its card without dimming.
  const show = (h: SVGGElement | null) => {
    clearTimeout(timer)
    owner = h
    const id = h?.dataset.id
    fig.classList.toggle('has-active', !!h && !('base' in h.dataset))
    for (const x of hits) {
      x.classList.toggle('is-active', !!id && x.dataset.ids!.split(' ').includes(id))
      x.setAttribute('aria-expanded', String(x === h))
    }
    const card = h && cardOf(h)
    for (const c of cards) c.classList.toggle('is-active', c === card)
    panel.classList.toggle('is-open', !!card)
    if (h && card) anchor(h)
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
  const close = () => {
    pin(null)
    show(null)
  }

  for (const h of hits) {
    h.addEventListener('pointerdown', (e) => (pointerType = e.pointerType))
    h.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || 'base' in h.dataset) return
      if (owner === h) clearTimeout(timer)
      // Crossing another part on the way to a card shouldn't swap it.
      else if (owner) later(() => show(h), SWITCH)
      else show(h)
    })
    h.addEventListener('pointerleave', (e) => {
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
    h.addEventListener('click', (e) => {
      e.stopPropagation()
      if (pinned === h) {
        pin(null)
        if (pointerType !== 'mouse' || 'base' in h.dataset) show(null)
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
        close()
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
      close()
      back.focus()
    } else if (e.key === 'Tab' && e.shiftKey && document.activeElement === links[0]) {
      e.preventDefault()
      back.focus()
    }
  })
  panel.addEventListener('focusout', (e) => {
    const to = e.relatedTarget as Node | null
    if (to && (panel.contains(to) || hits.includes(to as SVGGElement))) return
    settle()
  })
  // A tap or click anywhere off the parts and card closes a kept-open card.
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Element
    if (pinned && !panel.contains(t) && !t.closest?.('.w-hit')) close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pinned && !fig.contains(document.activeElement)) close()
  })
  addEventListener('resize', () => owner && anchor(owner))
  addEventListener('scroll', () => owner && anchor(owner), { passive: true })

  // ---------- Views ----------
  const groupFor = (l: Layout) => viewGroups.find((g) => g.dataset.layout === l)

  const press = (group: HTMLElement | undefined, view: string) => {
    for (const b of group?.querySelectorAll<HTMLButtonElement>('button') ?? []) {
      b.setAttribute('aria-pressed', String(b.dataset.view === view))
    }
  }

  // Breadboard: on the boards, or the same parts wired directly.
  const setDirect = (on: boolean) => {
    bbScene.classList.toggle('is-direct', on)
    // Without the boards, crop the empty space they leave above the devkit.
    bbSvg.setAttribute('viewBox', on ? '-100 124 812 696' : '-100 -24 812 844')
    press(groupFor('breadboard'), on ? 'direct' : 'board')
    close()
    store.set(DIRECT, on ? '1' : '0')
  }

  // PCB: one image at a time.
  const sheets = [...fig.querySelectorAll<HTMLElement>('#wd-scene-pcb .w-sheet')]
  const setPcbView = (view: string) => {
    for (const s of sheets) s.hidden = s.dataset.view !== view
    press(groupFor('pcb'), view)
    store.set(PCB_VIEW, view)
  }

  for (const g of viewGroups) {
    for (const b of g.querySelectorAll<HTMLButtonElement>('button')) {
      b.addEventListener('click', () => {
        if (g.dataset.layout === 'breadboard') setDirect(b.dataset.view === 'direct')
        else setPcbView(b.dataset.view!)
      })
    }
  }

  const setLayout = (next: Layout, focus = false) => {
    layout = next
    for (const t of tabs) {
      const on = t.dataset.layout === next
      t.setAttribute('aria-selected', String(on))
      t.tabIndex = on ? 0 : -1
      if (on && focus) t.focus()
    }
    for (const s of scenes) s.hidden = s.dataset.layout !== next
    const other = (el: HTMLElement) => !el.dataset.layouts!.split(' ').includes(next)
    for (const c of overviews) c.classList.toggle('is-other', other(c))
    for (const b of badges) b.classList.toggle('is-other', other(b))
    for (const g of viewGroups) g.classList.toggle('is-other', g.dataset.layout !== next)
    close()
    store.set(KEY, next)
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => setLayout(t.dataset.layout as Layout))
    t.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!step) return
      e.preventDefault()
      setLayout(tabs[(i + step + tabs.length) % tabs.length].dataset.layout as Layout, true)
    })
  })

  // ---------- Image viewer ----------
  const viewer = fig.querySelector<HTMLDialogElement>('.w-viewer')!
  const stage = viewer.querySelector<HTMLElement>('.w-viewer-stage')!
  const big = stage.querySelector('img')!
  const slider = viewer.querySelector<HTMLInputElement>('.w-zoom input')!
  const readout = viewer.querySelector('output')!
  const file = viewer.querySelector<HTMLAnchorElement>('.w-viewer-file')!
  const title = viewer.querySelector('h3')!
  const MIN = Number(slider.min)
  const MAX = Number(slider.max)
  let zoom = 100

  // 100% fits the whole image in the window; the slider zooms from there,
  // keeping the point under `at` (or the middle) still.
  const fitWidth = () => {
    const ratio = big.naturalWidth / big.naturalHeight || 1.5
    return Math.min(stage.clientWidth, stage.clientHeight * ratio)
  }
  const setZoom = (next: number, at?: { x: number; y: number }) => {
    next = Math.max(MIN, Math.min(MAX, Math.round(next)))
    const rect = stage.getBoundingClientRect()
    const px = at ? at.x - rect.left : stage.clientWidth / 2
    const py = at ? at.y - rect.top : stage.clientHeight / 2
    const fx = (stage.scrollLeft + px) / (stage.scrollWidth || 1)
    const fy = (stage.scrollTop + py) / (stage.scrollHeight || 1)
    zoom = next
    big.style.width = `${(fitWidth() * zoom) / 100}px`
    stage.scrollLeft = fx * stage.scrollWidth - px
    stage.scrollTop = fy * stage.scrollHeight - py
    slider.value = String(zoom)
    readout.textContent = `${zoom}%`
  }

  const open = (sheet: HTMLAnchorElement) => {
    const img = sheet.querySelector('img')!
    title.textContent = sheet.dataset.title ?? ''
    big.alt = img.alt
    file.href = sheet.href
    file.setAttribute('download', sheet.href.split('/').pop() ?? '')
    big.style.width = ''
    viewer.showModal()
    const ready = () => setZoom(100)
    if (big.src === img.src && big.complete) ready()
    else {
      big.addEventListener('load', ready, { once: true })
      big.src = img.src
    }
  }

  for (const sheet of fig.querySelectorAll<HTMLAnchorElement>('[data-zoom]')) {
    sheet.addEventListener('click', (e) => {
      e.preventDefault()
      open(sheet)
    })
  }
  slider.addEventListener('input', () => setZoom(Number(slider.value)))
  for (const b of viewer.querySelectorAll<HTMLButtonElement>('[data-step]')) {
    b.addEventListener('click', () => setZoom(zoom * (Number(b.dataset.step) > 0 ? 1.25 : 0.8)))
  }
  viewer.querySelector('.w-fit')!.addEventListener('click', () => setZoom(100))
  viewer.querySelector('.w-viewer-close')!.addEventListener('click', () => viewer.close())
  viewer.addEventListener('click', (e) => {
    if (e.target === viewer) viewer.close()
  })
  // Ctrl or ⌘ with the wheel (and trackpad pinches, which arrive the same
  // way) zoom around the pointer.
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoom(zoom * Math.exp(-e.deltaY / 300), { x: e.clientX, y: e.clientY })
    },
    { passive: false },
  )
  stage.addEventListener('keydown', (e) => {
    if (e.key === '+' || e.key === '=') setZoom(zoom * 1.25)
    else if (e.key === '-') setZoom(zoom * 0.8)
    else if (e.key === '0') setZoom(100)
  })
  // Drag to move around a zoomed image.
  let drag: { x: number; y: number; left: number; top: number } | null = null
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop }
    stage.setPointerCapture(e.pointerId)
    stage.classList.add('is-dragging')
  })
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return
    stage.scrollLeft = drag.left - (e.clientX - drag.x)
    stage.scrollTop = drag.top - (e.clientY - drag.y)
  })
  const endDrag = () => {
    drag = null
    stage.classList.remove('is-dragging')
  }
  stage.addEventListener('pointerup', endDrag)
  stage.addEventListener('pointercancel', endDrag)
  addEventListener('resize', () => viewer.open && setZoom(zoom))

  // ---------- Start ----------
  for (const g of viewGroups) g.hidden = false
  // A single view needs no tabs.
  fig.querySelector<HTMLElement>('.w-tabs')!.hidden = tabs.length < 2
  fig.classList.add('is-ready')
  setLayout(layout)
  setDirect(store.get(DIRECT) === '1')
  const pcbViews = sheets.map((s) => s.dataset.view!)
  if (pcbViews.length) {
    const savedView = store.get(PCB_VIEW)
    setPcbView(savedView && pcbViews.includes(savedView) ? savedView : pcbViews[0])
  }
}

export {}
