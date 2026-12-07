/*
 * Fig. 1: a street with a residential tower, drawn as a schematic that builds
 * itself. It opens as a site plan seen from straight above; as the buildings
 * rise, the camera comes down and round to a three-quarter view.
 *
 * The street is made up from a seed, in metres, then fitted to the strip.
 * Click the figure or its caption for another street.
 */
(() => {
  const canvas = document.querySelector('canvas[data-fig]')
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  const readout = document.querySelector('[data-fig-readout]')
  const redraw = document.querySelector('[data-fig-redraw]')
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')

  function seeded(seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, v))
  const easeOut = (p) => 1 - (1 - p) ** 3
  const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2)
  const FLOOR = 3
  const LEAD = 450 // how long the number field flickers on its own before the street starts
  const GLYPHS = '0123456789.+×/·'
  // A fixed random number for a cell and a moment, so a glyph can flicker without keeping state.
  const noise = (i, j) => {
    let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(j + 0x632be5ab, 0xc2b2ae35)
    h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f)
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
  }
  const glyph = (i, t) => GLYPHS[Math.floor(noise(i, Math.floor(t / 70)) * GLYPHS.length)]

  // ── The street ────────────────────────────────────────────
  const street = {
    make(seed, length) {
      const rand = seeded(seed)
      const pick = (a, b) => a + rand() * (b - a)
      const towerFloors = 16 + Math.floor(rand() * 8) // drawn first, so it never depends on the length
      const towerAt = pick(0.42, 0.58)
      const FRONT = 46
      const back = []
      for (let x = pick(0, 6); x + 16 < length; ) {
        const w = Math.min(pick(16, 30), length - x)
        back.push({ kind: 'back', x0: x, x1: x + w, y0: 16 - pick(11, 15), y1: 16, h: (3 + Math.floor(rand() * 6)) * FLOOR })
        x += w + pick(3, 6)
      }
      const lots = []
      for (let x = pick(0, 4); x + 14 < length; ) {
        const w = Math.min(pick(16, 27), length - x)
        lots.push({ x0: x, x1: x + w })
        x += w + pick(4, 7)
      }
      const mid = (lot) => (lot.x0 + lot.x1) / 2
      const towerLot = lots.reduce((best, lot) => (Math.abs(mid(lot) - length * towerAt) < Math.abs(mid(best) - length * towerAt) ? lot : best))
      const others = lots.filter((lot) => lot !== towerLot)
      const parkLot = others.length >= 3 ? others[Math.floor(rand() * others.length)] : null
      const front = []
      const parks = []
      let tower = null
      for (const lot of lots) {
        const w = lot.x1 - lot.x0
        const c = mid(lot)
        if (lot === towerLot) {
          const tw = Math.min(w, 22)
          tower = { kind: 'tower', x0: c - tw / 2, x1: c + tw / 2, y0: FRONT - 18, y1: FRONT, h: towerFloors * FLOOR, floors: towerFloors }
          front.push(tower, { kind: 'cap', x0: c - 3, x1: c + 3, y0: FRONT - 13, y1: FRONT - 8, base: tower.h, h: 3.5 })
        } else if (lot === parkLot) {
          parks.push({ x0: lot.x0, x1: lot.x1, y0: FRONT - 17, y1: FRONT })
          for (let i = 4 + Math.floor(rand() * 3); i > 0; i--)
            front.push({ kind: 'tree', x: pick(lot.x0 + 2.5, lot.x1 - 2.5), y: pick(FRONT - 15, FRONT - 2.5), r: pick(2, 2.9) })
        } else if (rand() < 0.4) {
          for (const hc of w > 21 ? [c - 5.6, c + 5.6] : [c]) front.push({ kind: 'house', x0: hc - 4.6, x1: hc + 4.6, y0: FRONT - 9, y1: FRONT, h: 6, roof: 3 })
        } else front.push({ kind: 'block', x0: lot.x0, x1: lot.x1, y0: FRONT - pick(14, 18), y1: FRONT, h: (3 + Math.floor(rand() * 5)) * FLOOR })
      }
      front.sort((a, b) => (a.x0 ?? a.x) - (b.x0 ?? b.x))
      const trees = []
      for (let x = pick(3, 8); x < length - 3; x += pick(9, 13)) if (rand() > 0.18) trees.push({ x, y: 48.6, r: 2.2 })
      return { length, back, front, parks, trees, tower }
    },
    // The camera: turned by theta, tilted by phi (90° looks straight down), with a
    // little perspective so that what is nearer is larger.
    view(st, theta, phi) {
      const [ct, sn, cp, sp] = [Math.cos(theta), Math.sin(theta), Math.cos(phi), Math.sin(phi)]
      return (x, y, z = 0) => {
        const dx = x - st.length / 2
        const dy = y - 32
        const xr = dx * ct - dy * sn
        const yr = dx * sn + dy * ct
        const f = 520 / (520 - (yr * cp + z * sp))
        return [xr * f, (yr * sp - z * cp) * f]
      }
    },
    setup(seed, w, h) {
      const END = [(18 * Math.PI) / 180, (21 * Math.PI) / 180]
      const availW = w - 24
      const availH = h - 30
      const bounds = (st, V, tall) => {
        const pts = [[0, -2, 0], [st.length, -2, 0], [0, 66, 0], [st.length, 66, 0]]
        if (tall) for (const b of [...st.back, ...st.front]) if (b.kind !== 'tree') pts.push([b.x0, b.y0, (b.base || 0) + b.h + (b.roof || 0)], [b.x1, b.y0, (b.base || 0) + b.h])
        const xy = pts.map((p) => V(...p))
        const xs = xy.map((p) => p[0])
        const ys = xy.map((p) => p[1])
        return { x0: Math.min(...xs), y0: Math.min(...ys), bw: Math.max(...xs) - Math.min(...xs), bh: Math.max(...ys) - Math.min(...ys) }
      }
      // Lengthen or shorten the street until the last view fills the strip both ways.
      let length = 300
      let st
      let last
      for (let i = 0; i < 6; i++) {
        st = this.make(seed, length)
        last = bounds(st, this.view(st, ...END), true)
        const fit = availW / last.bw / (availH / last.bh)
        if (Math.abs(fit - 1) < 0.03) break
        length = Math.max(90, length * fit)
      }
      const first = bounds(st, this.view(st, 0, Math.PI / 2), false)
      const s = Math.min(availW / last.bw, availH / last.bh, availW / first.bw, availH / first.bh)
      const place = (b, bottom) => [12 + (availW - b.bw * s) / 2 - b.x0 * s, 16 + (availH - b.bh * s) * (bottom ? 1 : 0.5) - b.y0 * s]
      const L = st.length
      const along = (x, from, span) => from + (span * x) / L
      for (const b of st.back) Object.assign(b, { t0: along(b.x0, 900, 900), dur: 700 })
      for (const b of st.front) {
        if (b.kind === 'tower') Object.assign(b, { t0: 1300, dur: 2000 })
        else if (b.kind === 'cap') Object.assign(b, { t0: 3250, dur: 260 })
        else if (b.kind === 'tree') Object.assign(b, { t0: along(b.x, 500, 500), dur: 320 })
        else Object.assign(b, { t0: along(b.x0, 1000, 1100), dur: 750 })
      }
      for (const t of st.trees) Object.assign(t, { t0: along(t.x, 450, 500), dur: 320 })

      // The number field: one glyph per character cell over the site. A cell on a footprint
      // belongs to that building and will settle on its height; the sweep locks cells from the left.
      const fontPx = w < 520 ? 7.5 : 9
      const dx = (fontPx * 0.68) / s
      const dy = (fontPx * 1.4) / s
      const owners = [...st.back, ...st.front].filter((b) => b.kind !== 'tree' && !b.base)
      const cells = []
      for (let y = dy / 2; y < 62; y += dy)
        for (let x = dx / 2; x < L; x += dx) {
          const i = cells.length
          const owner = owners.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) || null
          // Its height repeated across the footprint, whole numbers only.
          let ch = null
          if (owner) {
            const word = owner.h.toFixed(1)
            const col = Math.floor((x - owner.x0) / dx)
            const start = col - (col % (word.length + 1))
            ch = start + word.length <= Math.floor((owner.x1 - owner.x0) / dx) ? `${word} `[col - start] : ' '
          }
          cells.push({ x, y, i, owner, ch, on: noise(i, -1) * 220, lock: LEAD + (650 * x) / L + noise(i, -2) * 140 })
        }

      return { ...st, s, END, cells, from: place(first, false), to: place(last, true), end: 4000 + LEAD, readout: `${st.tower.floors} floors · ${st.tower.h} <span class="unit">m</span>` }
    },
    draw(g, st) {
      const { s, length: L } = st
      const k = (t0, dur) => g.k(t0 + LEAD, dur)
      const cam = easeInOut(k(700, 2700))
      const V = this.view(st, st.END[0] * cam, Math.PI / 2 - (Math.PI / 2 - st.END[1]) * cam)
      const ox = st.from[0] + (st.to[0] - st.from[0]) * cam
      const oy = st.from[1] + (st.to[1] - st.from[1]) * cam
      const P = (x, y, z) => {
        const [a, b] = V(x, y, z)
        return [ox + a * s, oy + b * s]
      }
      const LOOKS = {
        back: { color: 'inkDim', alpha: 0.55, width: 0.75, side: 0.05, front: 0.02, lines: 0.22 },
        block: { color: 'ink', alpha: 0.82, width: 1, side: 0.1, front: 0.04, lines: 0.26 },
        house: { color: 'ink', alpha: 0.82, width: 1, side: 0.1, front: 0.04, lines: 0 },
        tower: { color: 'ink', alpha: 1, width: 1.25, side: 0.2, front: 0.08, lines: 0.36 },
        cap: { color: 'ink', alpha: 1, width: 1, side: 0.2, front: 0.08, lines: 0 },
      }

      for (let gx = 0; gx <= L; gx += 10) for (let gy = 0; gy <= 60; gy += 10) g.dot(P(gx, gy))
      const ground = k(0, 650)
      const reach = L * ground
      if (ground > 0) {
        for (const y of [19.5, 23.5]) g.line([P(0, y), P(reach, y)], 'inkDim', 0.3, 0.75)
        for (const y of [51, 59]) g.line([P(0, y), P(reach, y)], 'inkDim', 0.75, 0.9)
        g.line([P(0, 55), P(reach, 55)], 'accentMinor', 0.7, 0.75, [5, 5])
        for (const p of st.parks)
          if (p.x0 < reach) g.line([P(p.x0, p.y0), P(p.x1, p.y0), P(p.x1, p.y1), P(p.x0, p.y1), P(p.x0, p.y0)], 'accentMinor', 0.6, 0.75, [2, 3])
      }

      // The number field flickers, then the sweep locks it cell by cell: a cell on a footprint
      // settles on that building's height and the rest go out. A building's numbers go as it rises.
      if (g.t < Infinity)
        for (const c of st.cells) {
          if (g.t < c.on) continue
          let ch = glyph(c.i, g.t)
          let color = 'inkDim'
          let alpha = 0.5 * clamp01((g.t - c.on) / 160)
          if (g.t >= c.lock) {
            if (c.owner && c.ch !== ' ') {
              const kind = c.owner.kind
              ch = c.ch
              color = kind === 'tower' ? 'accentStrong' : kind === 'back' ? 'inkDim' : 'ink'
              alpha = (kind === 'back' ? 0.55 : 0.75) * (1 - k(c.owner.t0, 260))
            } else alpha *= 1 - clamp01((g.t - c.lock) / 200)
          }
          if (alpha > 0.01) g.glyph(ch, ...P(c.x, c.y), color, alpha)
        }

      let rising = null
      const box = (b) => {
        const look = LOOKS[b.kind]
        const p = (b.kind === 'tower' ? easeInOut : easeOut)(k(b.t0, b.dur))
        const { x0, x1, y0, y1 } = b
        const z0 = b.base || 0
        if (p <= 0) {
          // Not started: its outline on the ground, once the ground has reached it.
          if (!z0 && x0 < reach) g.line([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), P(x0, y0)], look.color, look.alpha * 0.6, 0.8)
          return
        }
        const z = z0 + b.h * p
        g.face([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z), P(x1, y0, z)], look.color, look.alpha, look.width, look.side)
        g.face([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z), P(x0, y1, z)], look.color, look.alpha, look.width, look.front)
        if (b.kind === 'house') {
          const ridge = z + b.roof * p
          const ym = (y0 + y1) / 2
          g.face([P(x0, y0, z), P(x1, y0, z), P(x1, ym, ridge), P(x0, ym, ridge)], look.color, look.alpha, look.width, 0)
          g.face([P(x0, y1, z), P(x1, y1, z), P(x1, ym, ridge), P(x0, ym, ridge)], look.color, look.alpha, look.width, look.front)
          g.face([P(x1, y0, z), P(x1, y1, z), P(x1, ym, ridge)], look.color, look.alpha, look.width, look.side)
          return
        }
        g.face([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], look.color, look.alpha, look.width, 0)
        if (!look.lines) return
        for (let level = FLOOR; level < z - 0.6; level += FLOOR) g.line([P(x0, y1, level), P(x1, y1, level), P(x1, y0, level)], look.color, look.lines, 0.6)
        if (b.kind !== 'tower') return
        const bays = Math.round((x1 - x0) / 4.4)
        for (let i = 1; i < bays; i++) g.line([P(x0 + ((x1 - x0) * i) / bays, y1, 0), P(x0 + ((x1 - x0) * i) / bays, y1, z)], look.color, look.lines * 0.8, 0.6)
        for (let i = 1; i < 4; i++) g.line([P(x1, y0 + ((y1 - y0) * i) / 4, 0), P(x1, y0 + ((y1 - y0) * i) / 4, z)], look.color, look.lines * 0.8, 0.6)
        if (p < 1) {
          g.tip(P(x1, y1, z))
          rising = { pt: P(x1, y1, z), z }
        }
      }
      const tree = (t) => g.tree(P, t.x, t.y, t.r * s, s, easeOut(k(t.t0, t.dur)) * (0.45 + 0.55 * cam))

      // Back to front: the back row, the front row from the left, then the street trees.
      for (const b of st.back) box(b)
      for (const b of st.front) (b.kind === 'tree' ? tree : box)(b)
      for (const t of st.trees) tree(t)

      // While the tower rises, its floor and height count up beside the tip.
      if (rising) {
        const floor = String(Math.floor(rising.z / FLOOR)).padStart(2, '0')
        g.text(`${floor} · ${rising.z.toFixed(2)}`, rising.pt[0] + 9, rising.pt[1], 'accentStrong', 0.9)
      }

      // The figures settle left to right, each character flickering until its turn.
      const decode = (str, from) =>
        [...str].map((ch, i) => (ch === ' ' || ch === '·' || g.t - from > i * 22 ? ch : glyph(i + 7, g.t))).join('')

      // The figures: the tower's height, and the street's length between two crosses.
      const cross = ([x, y], alpha) => {
        g.line([[x - 4, y], [x + 4, y]], 'accent', alpha, 1)
        g.line([[x, y - 4], [x, y + 4]], 'accent', alpha, 1)
      }
      const a = P(0, 64)
      const b = P(L, 64)
      cross(a, ground)
      if (ground >= 1) cross(b, 1)
      const n = k(3450, 400)
      if (n <= 0) return
      const t = st.tower
      const [tx, ty] = P(t.x1, t.y0, t.h)
      g.line([[tx, ty], [tx + 12, ty - 9], [tx + 24, ty - 9]], 'accentStrong', n, 0.8)
      g.text(decode(`${t.floors} FLOORS · ${t.h.toFixed(2)}`, LEAD + 3450), tx + 29, ty - 8.5, 'accentStrong', n)
      const lerp = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
      const gap = 28 / (b[0] - a[0])
      g.line([lerp(0.02), lerp(0.5 - gap)], 'inkDim', 0.6 * n, 0.75)
      g.line([lerp(0.5 + gap), lerp(0.98)], 'inkDim', 0.6 * n, 0.75)
      const [mx, my] = lerp(0.5)
      g.text(decode(L.toFixed(2), LEAD + 3550), mx, my, 'inkDim', 0.8 * n, 'center')
    },
  }

  // ── The frame ─────────────────────────────────────────────

  let seed = 7
  let state = null
  let size = { w: 0, h: 0, dpr: 1 }
  let startedAt = null // null: show the finished drawing
  let frame = 0

  function colors() {
    const cs = getComputedStyle(document.documentElement)
    const read = (name) => cs.getPropertyValue(name).trim()
    return {
      bg: read('--bg'),
      ink: read('--ink'),
      inkDim: read('--ink-dim'),
      accent: read('--accent'),
      accentStrong: read('--accent-strong'),
      accentMinor: read('--accent-minor'),
      frame: read('--frame-line'),
    }
  }

  function paint(now) {
    const { w, h, dpr } = size
    const c = colors()
    const elapsed = startedAt === null ? Infinity : now - startedAt
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.lineJoin = 'round'
    const fontPx = w < 520 ? 7.5 : 9
    let tip = null

    const path = (pts, close) => {
      ctx.beginPath()
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      if (close) ctx.closePath()
    }
    const font = `${fontPx}px "IBM Plex Mono", ui-monospace, monospace`
    let fontSet = false
    const g = {
      w,
      h,
      t: elapsed,
      k: (t0, dur) => clamp01((elapsed - t0) / dur),
      glyph(ch, x, y, color, alpha) {
        if (!fontSet) (ctx.font = font), (fontSet = true)
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.globalAlpha = alpha
        ctx.fillStyle = c[color]
        ctx.fillText(ch, x, y)
      },
      tip: (pt) => (tip = pt),
      dot([x, y]) {
        ctx.globalAlpha = 1
        ctx.fillStyle = c.frame
        ctx.fillRect(Math.round(x) - 0.5, Math.round(y) - 0.5, 1.2, 1.2)
      },
      line(pts, color, alpha = 1, width = 1, dash) {
        path(pts)
        ctx.globalAlpha = alpha
        ctx.strokeStyle = c[color]
        ctx.lineWidth = width
        ctx.setLineDash(dash || [])
        ctx.stroke()
        ctx.setLineDash([])
      },
      // A face hides what is behind it, takes a light wash, then gets its outline.
      face(pts, color, alpha = 1, width = 1, wash = 0) {
        path(pts, true)
        ctx.globalAlpha = 1
        ctx.fillStyle = c.bg
        ctx.fill()
        if (wash) {
          ctx.globalAlpha = wash * alpha
          ctx.fillStyle = c.accent
          ctx.fill()
        }
        ctx.globalAlpha = alpha
        ctx.strokeStyle = c[color]
        ctx.lineWidth = width
        ctx.stroke()
      },
      crown(x, y, r, color = 'accentMinor', alpha = 1) {
        ctx.beginPath()
        ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2)
        ctx.globalAlpha = 1
        ctx.fillStyle = c.bg
        ctx.fill()
        ctx.globalAlpha = 0.14 * alpha
        ctx.fillStyle = c.accent
        ctx.fill()
        ctx.globalAlpha = 0.95 * alpha
        ctx.strokeStyle = c[color]
        ctx.lineWidth = 0.9
        ctx.stroke()
      },
      tree(P, x, y, r, s, p) {
        if (p <= 0) return
        g.line([P(x, y, 0), P(x, y, 3.2 * p)], 'accentMinor', 0.9, 0.9)
        const [cx, cy] = P(x, y, 5 * p)
        g.crown(cx, cy, r * p)
      },
      text(str, x, y, color, alpha = 1, align = 'left') {
        ctx.font = font
        ctx.textBaseline = 'middle'
        ctx.textAlign = align
        ctx.globalAlpha = alpha
        ctx.fillStyle = c[color]
        ctx.fillText(str, x, y)
      },
    }

    street.draw(g, state)

    // A mark where the drawing has got to.
    if (tip) {
      ctx.globalAlpha = 1
      ctx.fillStyle = c.accentStrong
      ctx.fillRect(tip[0] - 2.5, tip[1] - 2.5, 5, 5)
    }
    ctx.globalAlpha = 1

    if (elapsed < state.end) frame = requestAnimationFrame(paint)
    else startedAt = null
  }

  function show() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(paint)
  }

  /** Measures the strip and lays the street out again. True when it fits. */
  function build() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w < 40 || h < 40) return false
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    size = { w, h, dpr }
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    state = street.setup(seed, w, h)
    cancelAnimationFrame(readoutFrame)
    if (readout) readout.innerHTML = state.readout
    return true
  }

  // The caption's digits flicker while the street builds, then settle left to right as the
  // figures land on the drawing.
  let readoutFrame = 0
  function scrambleReadout(from) {
    cancelAnimationFrame(readoutFrame)
    if (!readout || startedAt === null) return
    const nodes = []
    const walk = document.createTreeWalker(readout, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) nodes.push({ node: walk.currentNode, text: walk.currentNode.data })
    const began = startedAt
    const tick = (now) => {
      const t = now - began
      let i = 0
      let done = true
      for (const n of nodes)
        n.node.data = [...n.text]
          .map((ch) => {
            const j = i++
            if (!/\d/.test(ch) || t > from + j * 30) return ch
            done = false
            return String(Math.floor(noise(j, Math.floor(t / 70)) * 10))
          })
          .join('')
      if (!done) readoutFrame = requestAnimationFrame(tick)
    }
    readoutFrame = requestAnimationFrame(tick)
  }

  function play() {
    if (!build()) return
    startedAt = reduceMotion.matches ? null : performance.now()
    show()
    scrambleReadout(LEAD + 3450)
  }

  function another() {
    seed += 1
    play()
  }

  canvas.addEventListener('click', another)
  redraw?.addEventListener('click', another)

  // A new width means a new layout; the drawing carries on from where it was.
  let lastWidth = 0
  new ResizeObserver(() => {
    if (canvas.clientWidth === lastWidth) return
    lastWidth = canvas.clientWidth
    // If the strip had no size when the page loaded (a hidden tab), start now.
    if (!state) play()
    else if (build()) show()
  }).observe(canvas)

  // Repaint in the new colors when the theme changes.
  new MutationObserver(() => state && show()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => state && show())

  // Start once the type is in, so the figures are set in the right face.
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve()
  Promise.race([fonts, new Promise((done) => setTimeout(done, 1200))]).then(() => {
    lastWidth = canvas.clientWidth
    if (!state) play()
  })
})()
