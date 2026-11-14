/*
 * Fig. 1: one building, drawn as a schematic that builds itself.
 * It opens as a floor plan seen from straight above. The camera comes down and
 * round while the building rises from that plan, and then the top floors lift
 * off, each showing its own plan.
 *
 * The building is made up from a seed, in metres, then fitted to the strip.
 * Click the figure or its caption for another one.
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

  // ── The drawing ───────────────────────────────────────────
  const GAP = 4.8 // metres between the floors that lift off
  const fig = {
    make(seed, half) {
      const rand = seeded(seed)
      const pick = (a, b) => a + rand() * (b - a)
      const base = 10 + Math.floor(rand() * 4) // the floors that stay closed
      const loose = 3 // the floors that lift off the top
      const w = 18 + Math.floor(rand() * 3) * 2
      const [x0, x1, y0, y1] = [-w / 2, w / 2, -14, 0]
      const ym = (y0 + y1) / 2
      const walls = []
      for (const [from, to] of [[y0, ym - 1.1], [ym + 1.1, y1]])
        for (let x = x0 + pick(3, 5); x < x1 - 2.5; x += pick(3.8, 6.2)) if (Math.abs(x) > 2.6) walls.push([x, from, to])
      const trees = [
        { x: x0 - pick(5, 8), y: pick(-10, -5), r: pick(2.4, 3.1) },
        { x: x1 + pick(6, 9), y: pick(-7, -2), r: pick(2.2, 2.8) },
      ]
      for (let x = -half + pick(5, 12); x < half - 4; x += pick(14, 22)) trees.push({ x, y: 3.2, r: 2.1, street: true })
      for (const t of trees) t.t0 = 450 + (500 * (t.x + half)) / (2 * half)
      // Lower buildings far behind, in two rows, for depth. The nearer row leaves
      // the space behind the tower empty.
      const far = []
      for (const [front, floors, alpha] of [[-92, 4, 0.2], [-56, 7, 0.36]])
        for (let x = -half + pick(0, 10); x < half; x += pick(8, 16)) {
          const bw = pick(14, 28)
          if (front < -80 || Math.abs(x + bw / 2) > w / 2 + 12)
            far.push({ x0: x, x1: x + bw, y0: front - pick(12, 16), y1: front, h: (2 + Math.floor(rand() * floors)) * FLOOR, alpha })
          x += bw
        }
      return { half, base, loose, x0, x1, y0, y1, ym, walls, trees, far, H: base * FLOOR }
    },
    // The camera: turned by theta, tilted by phi (90° looks straight down), with a
    // little perspective so that what is nearer is larger.
    view(theta, phi) {
      const [ct, sn, cp, sp] = [Math.cos(theta), Math.sin(theta), Math.cos(phi), Math.sin(phi)]
      return (x, y, z = 0) => {
        const xr = x * ct - y * sn
        const yr = x * sn + y * ct
        const f = 520 / (520 - (yr * cp + z * sp))
        return [xr * f, (yr * sp - z * cp) * f]
      }
    },
    setup(seed, w, h) {
      const END = [(11 * Math.PI) / 180, (23 * Math.PI) / 180]
      const availW = w - 24
      const availH = h - 30
      // The building sets the scale. The street then runs almost the width of the
      // strip and ends inside it, so nothing is cut off at the sides.
      const bounds = (st, V, tall) => {
        const top = tall ? st.H + st.loose * GAP + 1 : 0
        const xy = [[st.x0 - 6, -20, 0], [st.x1 + 6, -20, 0], [st.x0 - 6, 16, 0], [st.x1 + 6, 16, 0], [st.x0, st.y0, top], [st.x1, st.y0, top]].map((p) => V(...p))
        const xs = xy.map((p) => p[0])
        const ys = xy.map((p) => p[1])
        return { x0: Math.min(...xs), y0: Math.min(...ys), bw: Math.max(...xs) - Math.min(...xs), bh: Math.max(...ys) - Math.min(...ys) }
      }
      const fall = (availW / 2) * Math.tan(END[0]) * Math.sin(END[1])
      const probe = this.make(seed, 60)
      const last = bounds(probe, this.view(...END), true)
      const first = bounds(probe, this.view(0, Math.PI / 2), false)
      const s = Math.min(availW / last.bw, (availH - fall) / last.bh, availH / first.bh)
      const st = this.make(seed, ((availW / 2 - 10) / (s * Math.cos(END[0]))) * 0.96)
      const place = (b, room, bottom) => [12 + (availW - b.bw * s) / 2 - b.x0 * s, 16 + (room - b.bh * s) * (bottom ? 1 : 0.5) - b.y0 * s]
      const from = place(first, availH, false)
      const to = place(last, availH - fall, true)
      // Keep only the far buildings that sit wholly inside the strip.
      const end = this.view(...END)
      st.far = st.far.filter((b) =>
        [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].every(([x, y]) => {
          const px = to[0] + end(x, y)[0] * s
          return px > 8 && px < w - 8
        }),
      )
      const floors = st.base + st.loose
      return { ...st, s, END, from, to, end: 4300, readout: `${floors} floors · ${floors * FLOOR} <span class="unit">m</span>` }
    },
    draw(g, st) {
      const { s, half, x0, x1, y0, y1, ym, H, loose } = st
      const cam = easeInOut(g.k(700, 2500))
      const V = this.view(st.END[0] * cam, Math.PI / 2 - (Math.PI / 2 - st.END[1]) * cam)
      const ox = st.from[0] + (st.to[0] - st.from[0]) * cam
      const oy = st.from[1] + (st.to[1] - st.from[1]) * cam
      const P = (x, y, z) => {
        const [a, b] = V(x, y, z)
        return [ox + a * s, oy + b * s]
      }

      // The ground: a dot every ten metres, the street, and the plot.
      for (let gx = -Math.floor(half / 10) * 10; gx <= half; gx += 10) for (let gy = -20; gy <= 20; gy += 10) g.dot(P(gx, gy))
      const ground = g.k(0, 650)
      const reach = -half + 2 * half * ground
      if (ground > 0) {
        for (const y of [6, 14]) g.line([P(-half, y), P(reach, y)], 'inkDim', 0.7, 0.9)
        g.line([P(-half, 10), P(reach, 10)], 'accentMinor', 0.7, 0.75, [5, 5])
        g.line([P(x0 - 4, y0 - 4), P(x1 + 4, y0 - 4), P(x1 + 4, y1 + 2.5), P(x0 - 4, y1 + 2.5), P(x0 - 4, y0 - 4)], 'accentMinor', 0.6 * ground, 0.75, [2, 3])
      }

      const tree = (t) => g.tree(P, t.x, t.y, t.r * s, s, easeOut(g.k(t.t0, 320)) * (0.45 + 0.55 * cam))
      const slab = (z, wash) => g.face([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], 'ink', 1, 1.2, wash)
      // A floor plan on a slab: the hall, the rooms either side, and the core.
      const plan = (z, k) => {
        if (k <= 0) return
        const xe = x0 + (x1 - x0) * k
        for (const y of [ym - 1.1, ym + 1.1]) g.line([P(x0, y, z), P(xe, y, z)], 'accentMinor', 0.95, 0.8)
        for (const [x, from, to] of st.walls) if (x < xe) g.line([P(x, from, z), P(x, to, z)], 'accentMinor', 0.95, 0.8)
        if (xe > 2) g.face([P(-2, ym - 1.1, z), P(2, ym - 1.1, z), P(2, ym + 1.1, z), P(-2, ym + 1.1, z)], 'accentStrong', 1, 0.9, 0.3)
      }

      // The background comes up late and stays faint.
      for (const b of st.far) {
        const p = easeOut(g.k(2000 + (700 * (b.x0 + half)) / (2 * half), 900))
        if (p <= 0) continue
        const z = b.h * p
        const a = b.alpha * p
        g.face([P(b.x1, b.y0), P(b.x1, b.y1), P(b.x1, b.y1, z), P(b.x1, b.y0, z)], 'inkDim', a, 0.7, 0.12)
        g.face([P(b.x0, b.y1), P(b.x1, b.y1), P(b.x1, b.y1, z), P(b.x0, b.y1, z)], 'inkDim', a, 0.7, 0.04)
        g.face([P(b.x0, b.y0, z), P(b.x1, b.y0, z), P(b.x1, b.y1, z), P(b.x0, b.y1, z)], 'inkDim', a, 0.7, 0)
      }

      for (const t of st.trees) if (!t.street && t.x < x0) tree(t)

      // The closed part of the building rises from its plan.
      const rise = easeOut(g.k(900, 1400))
      const hb = H * rise
      if (rise > 0) {
        g.face([P(x1, y0), P(x1, y1), P(x1, y1, hb), P(x1, y0, hb)], 'ink', 1, 1.2, 0.18)
        g.face([P(x0, y1), P(x1, y1), P(x1, y1, hb), P(x0, y1, hb)], 'ink', 1, 1.2, 0.07)
        for (let level = FLOOR; level < hb - 0.5; level += FLOOR) g.line([P(x0, y1, level), P(x1, y1, level), P(x1, y0, level)], 'ink', 0.28, 0.6)
        if (rise < 1) g.tip(P(x1, y1, hb))
      }
      slab(hb, 0.08)
      plan(hb, rise > 0 ? 1 : ground)

      // Then the top floors lift off, the highest first, each showing its plan.
      const lift = (k) => easeOut(g.k(2300 + (loose - 1 - k) * 280, 650))
      const topZ = H + loose * GAP * lift(loose - 1)
      if (lift(loose - 1) > 0)
        for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) g.line([P(x, y, H), P(x, y, topZ)], 'inkDim', 0.4, 0.7, [2, 3])
      for (let k = 0; k < loose; k++) {
        const pk = lift(k)
        if (pk <= 0) continue
        const z = H + (k + 1) * GAP * pk
        g.face([P(x1, y0, z - 0.6), P(x1, y1, z - 0.6), P(x1, y1, z), P(x1, y0, z)], 'ink', 1, 0.9, 0.2)
        g.face([P(x0, y1, z - 0.6), P(x1, y1, z - 0.6), P(x1, y1, z), P(x0, y1, z)], 'ink', 1, 0.9, 0.08)
        slab(z, 0.06)
        plan(z, 1)
        if (k === loose - 1 && pk < 1) g.tip(P(x1, y1, z))
      }

      for (const t of st.trees) if (t.street || t.x > x0) tree(t)

      // A cross at each end of the street, then the levels beside the building.
      for (const [x, alpha] of [[-half, ground], [half, ground >= 1 ? 1 : 0]]) {
        const [cx, cy] = P(x, 18)
        g.line([[cx - 4, cy], [cx + 4, cy]], 'accent', alpha, 1)
        g.line([[cx, cy - 4], [cx, cy + 4]], 'accent', alpha, 1)
      }
      const n = g.k(3400, 400)
      if (n <= 0) return
      const level = (z, floor) => {
        const [lx, ly] = P(x1, y0, z)
        g.line([[lx + 6, ly], [lx + 20, ly]], 'accentStrong', 0.9 * n, 0.75)
        g.text(floor ? `${String(floor).padStart(2, '0')}  +${(floor * FLOOR).toFixed(2)}` : 'GROUND  ±0.00', lx + 25, ly - 0.5, 'accentStrong', n, 'left', true)
      }
      level(0, 0)
      level(H, st.base)
      for (let k = 0; k < loose; k++) level(H + (k + 1) * GAP, st.base + 1 + k)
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
    const g = {
      w,
      h,
      k: (t0, dur) => clamp01((elapsed - t0) / dur),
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
      text(str, x, y, color, alpha = 1, align = 'left', backed = false) {
        ctx.font = `${fontPx}px "IBM Plex Mono", ui-monospace, monospace`
        if (backed) {
          // A patch of page behind the words, so they read over a drawing.
          ctx.globalAlpha = 0.85 * alpha
          ctx.fillStyle = c.bg
          ctx.fillRect(x - 3, y - fontPx * 0.8, ctx.measureText(str).width + 6, fontPx * 1.6)
        }
        ctx.textBaseline = 'middle'
        ctx.textAlign = align
        ctx.globalAlpha = alpha
        ctx.fillStyle = c[color]
        ctx.fillText(str, x, y)
      },
    }

    fig.draw(g, state)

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

  /** Measures the strip and lays the drawing out again. True when it fits. */
  function build() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w < 40 || h < 40) return false
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    size = { w, h, dpr }
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    state = fig.setup(seed, w, h)
    if (readout) readout.innerHTML = state.readout
    return true
  }

  function play() {
    if (!build()) return
    startedAt = reduceMotion.matches ? null : performance.now()
    show()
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
