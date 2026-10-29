<script setup>
/**
 * The login page's playground, drawn on a canvas that fills its parent: a taska on the hill
 * with trees and a fence, a lawn with flowers, a swing, a slide and a sandbox, and the
 * children — two on the equipment, three who walk toward the pointer (one flying a kite,
 * all of them kicking the ball about). Bees, Si Comel's own, circle the pointer. A tap on
 * the open playground throws confetti and sets everyone waving.
 *
 * `stage` is the element the play should happen in front of (the open frame beside the
 * form on a wide screen); when it is hidden, or not given, the whole canvas is the stage.
 * Nothing moves for people who ask for reduced motion, and the loop stops while the
 * canvas is off screen.
 */
const props = defineProps({
  stage: { type: Object, default: null },
  greetings: { type: Array, default: () => ['Hai! 👋', 'Jom main! 🏖️', 'Ceria! ✨'] },
})
const canvas = ref(null)
let stop = () => {}
onMounted(() => { stop = play(canvas.value, props) })
onBeforeUnmount(() => stop())

const TAU = Math.PI * 2
// home: where along the stage each child stands; row: how far down it
const KIDS = [
  { kind: 'boy', home: 0.34, row: 0.8, size: 0.95, skin: '#e8b48a', shirt: '#0284c7', pants: '#1e3a8a', hat: '#ea580c', kite: true },
  { kind: 'girl', home: 0.74, row: 0.82, size: 0.9, skin: '#f3c9a0', shirt: '#fbbf24', pants: '#fff7ed', hat: '#ec4899', balloon: '#10b981' },
  { kind: 'bee', home: 0.18, row: 0.86, size: 0.75, skin: '#d9a066', shirt: '#facc15', pants: '#78350f', hat: '#facc15', balloon: '#8b5cf6' },
]
// the two who stay on the equipment
const SWINGER = { skin: '#f0c49b', shirt: '#a78bfa', pants: '#4c1d95', hair: '#3f2a14' }
const SLIDER = { skin: '#dca37a', shirt: '#10b981', pants: '#1e3a8a', hair: '#1e293b' }
const BEES = [{ size: 1, orbit: 46, phase: 0 }, { size: 0.85, orbit: 72, phase: 2.1 }, { size: 0.75, orbit: 98, phase: 4.2 }]
const CLOUDS = [
  { row: 0.1, size: 0.9, speed: 0.011, offset: 80 },
  { row: 0.2, size: 0.7, speed: 0.007, offset: 500 },
  { row: 0.05, size: 1.1, speed: 0.014, offset: 850 },
]
const BIRDS = [{ row: 0.1, speed: 0.05, offset: 0, size: 1 }, { row: 0.13, speed: 0.05, offset: 30, size: 0.8 }, { row: 0.27, speed: 0.035, offset: 600, size: 0.9 }]
const BUTTERFLIES = [{ fx: 0.22, fy: 0.76, a: '#f472b6', b: '#fb7185', phase: 0 }, { fx: 0.8, fy: 0.72, a: '#38bdf8', b: '#818cf8', phase: 2.4 }]
const BUNTING = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6']
const BUBBLES = ['#f59e0b', '#06b6d4', '#ec4899', '#10b981', '#6366f1']
const RAINBOW = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6']
const PETALS = ['#f472b6', '#ffffff', '#facc15', '#a78bfa', '#fb7185', '#f97316']
const SCHOOL = 0.56 // where the taska stands, as a fraction of the stage
const BALL_ROW = 0.84

/** A small seeded random, so the flowers grow in the same places on every visit. */
function seeded(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let t = Math.imul(n ^ (n >>> 15), 1 | n)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = seeded(11)
// fx/fy are fractions of the stage; none grow in the sandbox
const FLOWERS = Array.from({ length: 40 }, () => ({ fx: rand(), fy: 0.74 + rand() * 0.25, color: PETALS[Math.floor(rand() * PETALS.length)], phase: rand() * TAU }))
  .filter((f) => !(Math.abs(f.fx - 0.55) < 0.17 && f.fy < 0.9))
  .sort((a, b) => a.fy - b.fy)
const TUFTS = Array.from({ length: 40 }, () => ({ fx: rand(), fy: 0.72 + rand() * 0.27 }))

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const pick = (a) => a[Math.floor(Math.random() * a.length)]

/** A rounded rectangle on the current path — ctx.roundRect is missing on older iPads. */
function rr(c, x, y, w, h, r) {
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r]
  c.moveTo(x + tl, y)
  c.arcTo(x + w, y, x + w, y + h, tr)
  c.arcTo(x + w, y + h, x, y + h, br)
  c.arcTo(x, y + h, x, y, bl)
  c.arcTo(x, y, x + w, y, tl)
  c.closePath()
}

/** Fills circles, given as [x, y, r], in one go. */
function blob(c, circles) {
  c.beginPath()
  for (const [x, y, r] of circles) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU) }
  c.fill()
}

/** Cheeks, eyes looking along angle la by ld, and a smile — or an open mouth, going down the slide. */
function face(c, fr, fy, la, ld, open = false) {
  c.fillStyle = 'rgba(244, 63, 94, 0.4)'
  blob(c, [[-fr * 0.5, fy + fr * 0.2, fr * 0.22], [fr * 0.5, fy + fr * 0.2, fr * 0.22]])
  c.fillStyle = '#fff'
  blob(c, [[-fr * 0.38, fy - fr * 0.06, fr * 0.22], [fr * 0.38, fy - fr * 0.06, fr * 0.22]])
  const ex = Math.cos(la) * ld, ey = Math.sin(la) * ld * 0.7
  c.fillStyle = '#0f172a'
  blob(c, [[-fr * 0.38 + ex, fy - fr * 0.06 + ey, fr * 0.14], [fr * 0.38 + ex, fy - fr * 0.06 + ey, fr * 0.14]])
  if (open) {
    c.fillStyle = '#9a3412'; c.beginPath(); c.ellipse(0, fy + fr * 0.4, fr * 0.16, fr * 0.2, 0, 0, TAU); c.fill()
  } else {
    c.strokeStyle = '#9a3412'; c.lineWidth = 1.8; c.lineCap = 'round'
    c.beginPath(); c.arc(0, fy + fr * 0.25, fr * 0.28, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke()
  }
}

function play(cv, props) {
  const ctx = cv.getContext('2d')
  if (!ctx) return () => {}
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let w = 0, h = 0, raf = 0, last = 0, onScreen = true, bubbleAt = 0
  // the stage in canvas pixels, and the scale the scene is drawn at
  let x0 = 0, y0 = 0, sw = 0, sh = 0, s = 1
  const at = (f) => x0 + sw * f
  const gy = (f) => y0 + sh * f
  // lawn things are drawn larger the nearer they are
  const depth = (fy) => s * (0.7 + (fy - 0.72) * 2)
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, moved: false }
  const kids = KIDS.map((k) => ({ ...k, x: 0, y: 0, v: 0, facing: 1, step: 0, walking: false, waveUntil: 0, hand: null }))
  const bees = BEES.map((b) => ({ ...b, x: null, y: 0, dir: 1 }))
  const kite = { x: null, y: 0, knot: [0, 0] }
  const ball = { x: null, vx: 0, spin: 0 }
  let hill = [] // the far hill's top edge, sampled each frame so things can stand on it
  const bits = [] // bubbles and confetti

  // The stage moves when the page scrolls, so it is read every frame.
  function measure() {
    const c = cv.getBoundingClientRect()
    const st = props.stage?.getBoundingClientRect()
    if (st && st.width > 1) { x0 = st.left - c.left; y0 = st.top - c.top; sw = st.width; sh = st.height }
    else { x0 = 0; y0 = 0; sw = w; sh = h }
    // as large as the stage allows — by its height, or its width when that is the tighter
    s = clamp(Math.min(sh / 540, sw / 520), 0.5, 1.25)
  }

  function resize() {
    const wasW = w
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = cv.clientWidth; h = cv.clientHeight
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    measure()
    // A phone's address bar changes the height only; nobody needs sending home for that.
    if (w !== wasW) {
      for (const k of kids) k.x = at(k.home)
      ball.x = null; ball.vx = 0; kite.x = null
    }
    if (!ptr.moved) { ptr.x = ptr.tx = at(0.62); ptr.y = ptr.ty = gy(0.42) }
    if (still || !raf) draw(performance.now(), 0)
  }

  const look = (hx, hy, fr, f = 1) => {
    const dx = (ptr.x - hx) * f, dy = ptr.y - hy
    return [Math.atan2(dy, dx), Math.min(fr * 0.08, Math.hypot(dx, dy) * 0.015)]
  }

  function hillY(x) {
    for (let i = 1; i < hill.length; i++) {
      if (hill[i][0] >= x) {
        const [ax, ay] = hill[i - 1], [bx, by] = hill[i]
        return ay + (by - ay) * ((x - ax) / (bx - ax || 1))
      }
    }
    return hill[hill.length - 1][1]
  }

  function bubble(x, y) {
    if (bits.length > 160) return
    bits.push({
      kind: 'bubble', x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 1.5, vy: -1 - Math.random() * 1.8,
      size: (5 + Math.random() * 6) * Math.max(s, 0.7), color: pick(BUBBLES), alpha: 0.85, spin: 0, turn: 0,
    })
  }
  function confetti(x, y) {
    const colors = ['#f43f5e', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899']
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * TAU, v = 2 + Math.random() * 4
      bits.push({
        kind: Math.random() > 0.5 ? 'star' : 'heart', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.5,
        size: (6 + Math.random() * 8) * Math.max(s, 0.7), color: pick(colors), alpha: 1,
        spin: Math.random() * Math.PI, turn: (Math.random() - 0.5) * 0.2,
      })
    }
  }

  function onMove(e) {
    const c = cv.getBoundingClientRect()
    ptr.tx = e.clientX - c.left; ptr.ty = e.clientY - c.top; ptr.moved = true
    if (Math.random() < 0.35 && ptr.tx >= 0 && ptr.ty >= 0 && ptr.tx <= w && ptr.ty <= h) bubble(ptr.tx, ptr.ty)
  }
  function onDown(e) {
    onMove(e)
    confetti(ptr.tx, ptr.ty)
    const until = performance.now() + 1400
    for (const k of kids) k.waveUntil = until
  }

  function draw(now, k) {
    if (!w || !h) return
    measure()
    if (k) {
      const e = 1 - Math.pow(0.92, k)
      ptr.x += (ptr.tx - ptr.x) * e; ptr.y += (ptr.ty - ptr.y) * e
    }
    const px = (ptr.x - w / 2) * 0.03, py = (ptr.y - h / 2) * 0.03
    const c = ctx

    // sky, warming to honey at the horizon, with a faint rainbow over the taska
    const sky = c.createLinearGradient(0, 0, 0, gy(0.75))
    sky.addColorStop(0, '#38bdf8'); sky.addColorStop(0.45, '#7dd3fc')
    sky.addColorStop(0.8, '#bae6fd'); sky.addColorStop(1, '#fff4da')
    c.fillStyle = sky; c.fillRect(0, 0, w, h)
    const band = 7 * s, rbR = Math.min(sw * 0.44, sh * 0.5)
    c.save(); c.globalAlpha = 0.3; c.lineWidth = band
    RAINBOW.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); c.arc(at(0.5), gy(0.66), rbR - i * band, Math.PI, TAU); c.stroke() })
    c.restore()

    // the sun, who watches the pointer
    const sx = at(0.86) + px * 0.4, sy = gy(0.14) + py * 0.4, sr = 34 * s
    const glow = c.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 3.2)
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.9)'); glow.addColorStop(0.5, 'rgba(253, 224, 71, 0.4)')
    glow.addColorStop(1, 'rgba(254, 249, 195, 0)')
    c.fillStyle = glow; c.beginPath(); c.arc(sx, sy, sr * 3.2, 0, TAU); c.fill()
    c.fillStyle = '#facc15'; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill()
    const sa = Math.atan2(ptr.y - sy, ptr.x - sx), sd = Math.min(3, Math.hypot(ptr.x - sx, ptr.y - sy) * 0.005) * s
    c.fillStyle = '#854d0e'; c.beginPath()
    c.arc(sx - sr * 0.3 + Math.cos(sa) * sd, sy - sr * 0.12 + Math.sin(sa) * sd, 3 * s, 0, TAU)
    c.arc(sx + sr * 0.3 + Math.cos(sa) * sd, sy - sr * 0.12 + Math.sin(sa) * sd, 3 * s, 0, TAU)
    c.fill()
    c.strokeStyle = '#854d0e'; c.lineWidth = 2.5 * s; c.lineCap = 'round'
    c.beginPath(); c.arc(sx, sy + sr * 0.18, sr * 0.24, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke()

    // drifting clouds
    c.fillStyle = 'rgba(255, 255, 255, 0.9)'
    for (const cl of CLOUDS) {
      const span = w + 300 * s
      c.save()
      c.translate(((now * cl.speed + cl.offset) % span) - 150 * s + px * 0.6, gy(cl.row) + py * 0.6)
      c.scale(cl.size * s, cl.size * s)
      c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.arc(20, -6, 20, 0, TAU); c.arc(42, 2, 22, 0, TAU); c.arc(-18, 4, 18, 0, TAU)
      c.fill(); c.restore()
    }

    birds(c, now)
    const flyer = kids.find((kid) => kid.kite)
    kiteBody(c, now, k, flyer)

    // the far hill: trees, the taska, bushes and a picket fence along its top
    c.save(); c.translate(px * 0.8, py * 0.8)
    const H = [[-60, gy(0.68)], [w * 0.35, gy(0.58)], [w * 0.6, gy(0.64)], [w + 60, gy(0.56)]]
    hill = []
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      hill.push([0, 1].map((d) => b.reduce((sum, bi, j) => sum + bi * H[j][d], 0)))
    }
    c.beginPath(); c.moveTo(...H[0]); c.bezierCurveTo(...H[1], ...H[2], ...H[3])
    c.lineTo(w + 60, h + 60); c.lineTo(-60, h + 60); c.closePath()
    const hillFill = c.createLinearGradient(0, gy(0.56), 0, h)
    hillFill.addColorStop(0, '#86efac'); hillFill.addColorStop(1, '#4ade80')
    c.fillStyle = hillFill; c.fill()
    tree(c, at(0.31), now, 1)
    tree(c, at(0.8), now, 0.9)
    school(c, at(SCHOOL), now)
    for (const f of [0.03, 0.19, 0.69, 0.96]) bush(c, at(f))
    fence(c)
    c.restore()

    // the lawn and everything standing on it
    c.save(); c.translate(px * 1.1, py * 1.1)
    c.beginPath(); c.moveTo(-100, h + 100); c.lineTo(-100, gy(0.7))
    c.bezierCurveTo(w * 0.3, gy(0.67), w * 0.6, gy(0.72), w * 1.1, gy(0.68))
    c.lineTo(w * 1.1, h + 100); c.closePath()
    const lawn = c.createLinearGradient(0, gy(0.68), 0, Math.max(h, gy(1)))
    lawn.addColorStop(0, '#22c55e'); lawn.addColorStop(0.5, '#16a34a'); lawn.addColorStop(1, '#15803d')
    c.fillStyle = lawn; c.fill()
    c.fillStyle = 'rgba(255, 255, 255, 0.07)'
    for (const [fx, fy, rx, ry] of [[0.2, 0.9, 0.22, 0.035], [0.8, 0.95, 0.2, 0.03], [0.4, 0.77, 0.16, 0.02]]) {
      c.beginPath(); c.ellipse(at(fx), gy(fy), sw * rx, sh * ry, 0, 0, TAU); c.fill()
    }
    c.strokeStyle = '#15803d'; c.lineWidth = 1.4 * s; c.lineCap = 'round'; c.beginPath()
    for (const t of TUFTS) {
      const x = at(t.fx), y = gy(t.fy), z = depth(t.fy)
      for (const d of [-3, 0, 3]) { c.moveTo(x + d * z, y); c.quadraticCurveTo(x + d * z * 1.2, y - 4 * z, x + d * z * 1.8, y - (d ? 6 : 8) * z) }
    }
    c.stroke()
    stones(c)
    swing(c, at(0.1), gy(0.69), now)
    slide(c, at(0.88), gy(0.71), now)
    sandbox(c, at(0.55), gy(0.82))
    flowers(c, now)
    c.restore()

    // the children: idle at home until the pointer moves, then off after it
    moveBall(k)
    let ballDrawn = false
    const lo = at(0.06), hi = at(0.94)
    kids.forEach((kid, i) => {
      kid.y = gy(kid.row)
      if (k) {
        const target = ptr.moved ? clamp(ptr.x + (i - 1) * 60 * s, lo, hi) : at(kid.home)
        const dx = target - kid.x
        if (Math.abs(dx) > 14 * s) {
          kid.v = Math.sign(dx) * Math.min(3.2 * s, Math.abs(dx) * 0.04)
          kid.x += kid.v * k; kid.facing = Math.sign(kid.v); kid.walking = true; kid.step += 0.22 * k
        } else { kid.v = 0; kid.walking = false }
        if (ptr.moved && Math.hypot(ptr.x - kid.x, ptr.y - kid.y) < 140 * s) kid.waveUntil = Math.max(kid.waveUntil, now + 300)
      }
      kid.x = clamp(kid.x, lo, hi)
      if (!ballDrawn && kid.row > BALL_ROW) { drawBall(c); ballDrawn = true }
      drawKid(c, kid, now, props.greetings[i])
    })
    if (!ballDrawn) drawBall(c)
    if (flyer?.hand) {
      const [kx, ky] = kite.knot, [hx, hy] = flyer.hand
      c.strokeStyle = 'rgba(51, 65, 85, 0.55)'; c.lineWidth = 1
      c.beginPath(); c.moveTo(kx, ky); c.quadraticCurveTo((kx + hx) / 2 + 20 * s, (ky + hy) / 2 + 30 * s, hx, hy); c.stroke()
    }

    for (const b of BUTTERFLIES) butterfly(c, b, now)

    // bees circling the pointer
    bees.forEach((b) => {
      const a = now * 0.0009 + b.phase
      const tx = ptr.x + Math.cos(a) * b.orbit * s, ty = ptr.y + Math.sin(a) * b.orbit * s * 0.6
      if (b.x == null || !k) { b.x = tx; b.y = ty }
      else {
        const e = 1 - Math.pow(0.94, k)
        const vx = (tx - b.x) * e
        b.x += vx; b.y += (ty - b.y) * e
        if (Math.abs(vx) > 0.4) b.dir = Math.sign(vx)
      }
      drawBee(c, b, now, b.size * Math.max(s, 0.7))
    })

    // bubbles drift up from the sandbox now and then
    if (k && now > bubbleAt) { bubble(at(0.3 + Math.random() * 0.65), gy(0.86)); bubbleAt = now + 900 }
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i]
      if (k) {
        p.x += p.vx * k; p.y += p.vy * k; p.spin += p.turn * k; p.alpha -= 0.011 * k
        if (p.kind !== 'bubble') p.vy += 0.06 * k
      }
      if (p.alpha <= 0) { bits.splice(i, 1); continue }
      c.save(); c.translate(p.x, p.y); c.rotate(p.spin); c.globalAlpha = p.alpha
      c.beginPath()
      if (p.kind === 'bubble') {
        c.arc(0, 0, p.size, 0, TAU)
        c.fillStyle = 'rgba(255, 255, 255, 0.4)'; c.fill()
        c.strokeStyle = p.color; c.lineWidth = 1.8; c.stroke()
        c.beginPath(); c.arc(-p.size * 0.3, -p.size * 0.3, p.size * 0.25, 0, TAU); c.fillStyle = '#fff'; c.fill()
      } else if (p.kind === 'star') {
        for (let n = 0; n < 4; n++) {
          c.lineTo(Math.cos((n * Math.PI) / 2) * p.size, Math.sin((n * Math.PI) / 2) * p.size)
          c.lineTo(Math.cos(((n + 0.5) * Math.PI) / 2) * p.size * 0.35, Math.sin(((n + 0.5) * Math.PI) / 2) * p.size * 0.35)
        }
        c.closePath(); c.fillStyle = p.color; c.fill()
      } else {
        c.moveTo(0, p.size * 0.3)
        c.bezierCurveTo(-p.size, -p.size * 0.5, -p.size * 0.5, -p.size, 0, -p.size * 0.4)
        c.bezierCurveTo(p.size * 0.5, -p.size, p.size, -p.size * 0.5, 0, p.size * 0.3)
        c.fillStyle = p.color; c.fill()
      }
      c.restore()
    }
  }

  // Birds crossing from the right edge of the page to behind the form.
  function birds(c, now) {
    const span = w + 40 - x0
    c.strokeStyle = '#334155'; c.lineCap = 'round'
    for (const b of BIRDS) {
      const z = b.size * Math.max(s, 0.6), x = w + 20 - ((now * b.speed + b.offset) % span)
      const y = gy(b.row) + Math.sin(now * 0.0015 + b.offset) * 5 * s, f = Math.sin(now * 0.012 + b.offset) * 3 * z
      c.lineWidth = 1.6 * z; c.beginPath()
      c.moveTo(x - 8 * z, y - f); c.quadraticCurveTo(x - 4 * z, y - 5 * z, x, y)
      c.quadraticCurveTo(x + 4 * z, y - 5 * z, x + 8 * z, y - f); c.stroke()
    }
  }

  // The kite trails behind whoever flies it, lazily, and keeps clear of the sun.
  function kiteBody(c, now, k, flyer) {
    const tx = clamp(flyer.x - flyer.facing * sw * 0.16, at(0.1), at(0.66))
    const ty = gy(0.17) + Math.sin(now * 0.0011) * sh * 0.025
    if (kite.x == null || !k) { kite.x = tx; kite.y = ty }
    else { const e = 1 - Math.pow(0.985, k); kite.x += (tx - kite.x) * e; kite.y += (ty - kite.y) * e }
    const tilt = clamp((tx - kite.x) * 0.004, -0.4, 0.4) + Math.sin(now * 0.0017) * 0.1
    const z = Math.max(s, 0.6)
    c.save(); c.translate(kite.x, kite.y); c.rotate(tilt)
    c.strokeStyle = '#475569'; c.lineWidth = 1.2 * z; c.lineCap = 'round'
    const tail = []
    c.beginPath(); c.moveTo(0, 30 * z)
    for (let j = 1; j <= 4; j++) {
      const p = [Math.sin(now * 0.004 + j * 0.9) * 7 * z, (30 + j * 15) * z]
      c.lineTo(...p); tail.push(p)
    }
    c.stroke()
    tail.forEach(([bx, by], j) => {
      c.fillStyle = BUNTING[j]; c.beginPath()
      c.moveTo(bx, by); c.lineTo(bx - 5 * z, by - 3 * z); c.lineTo(bx - 5 * z, by + 3 * z); c.closePath()
      c.moveTo(bx, by); c.lineTo(bx + 5 * z, by - 3 * z); c.lineTo(bx + 5 * z, by + 3 * z); c.closePath()
      c.fill()
    })
    // the sail, in the group's orange and honey
    const T = [0, -26 * z], R = [19 * z, -3 * z], B = [0, 30 * z], L = [-19 * z, -3 * z], C = [0, -3 * z]
    for (const [a, b, col] of [[T, R, '#f97316'], [R, B, '#facc15'], [B, L, '#f97316'], [L, T, '#facc15']]) {
      c.fillStyle = col; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...C); c.closePath(); c.fill()
    }
    c.strokeStyle = '#78350f'; c.beginPath(); c.moveTo(...T); c.lineTo(...B); c.moveTo(...L); c.lineTo(...R); c.stroke()
    c.restore()
    kite.knot = [kite.x - 4 * z * Math.sin(tilt), kite.y + 4 * z * Math.cos(tilt)]
  }

  // A round-crowned tree with a little fruit, swaying.
  function tree(c, x, now, size) {
    const z = s * size, base = hillY(x) + 4 * s
    const cx = x + Math.sin(now * 0.0012 + x) * 1.5 * z, cy = base - 84 * z
    c.fillStyle = 'rgba(21, 128, 61, 0.35)'; c.beginPath(); c.ellipse(x, base, 30 * z, 6 * z, 0, 0, TAU); c.fill()
    c.fillStyle = '#92400e'; c.beginPath(); rr(c, x - 6 * z, base - 62 * z, 12 * z, 62 * z, 4 * z); c.fill()
    c.fillStyle = '#15803d'
    blob(c, [[cx - 26 * z, cy + 12 * z, 24 * z], [cx + 26 * z, cy + 10 * z, 26 * z], [cx, cy, 34 * z], [cx, cy - 26 * z, 26 * z]])
    c.fillStyle = '#22c55e'
    blob(c, [[cx - 20 * z, cy + 4 * z, 20 * z], [cx + 18 * z, cy, 22 * z], [cx - 2 * z, cy - 22 * z, 22 * z]])
    c.fillStyle = '#4ade80'
    blob(c, [[cx - 10 * z, cy - 24 * z, 10 * z], [cx - 22 * z, cy - 2 * z, 8 * z]])
    c.fillStyle = '#ef4444'
    blob(c, [[cx + 14 * z, cy + 14 * z, 3.2 * z], [cx - 16 * z, cy + 16 * z, 3.2 * z], [cx + 22 * z, cy - 10 * z, 3.2 * z], [cx - 6 * z, cy - 32 * z, 3 * z]])
  }

  // The taska: orange roof, windows with flower boxes, a sign over the door, a bee in the gable.
  function school(c, x, now) {
    const W = 150 * s, left = x - W / 2, base = hillY(x) + 6 * s, top = base - 70 * s
    c.fillStyle = 'rgba(21, 128, 61, 0.3)'; c.beginPath(); c.ellipse(x, base, W * 0.6, 7 * s, 0, 0, TAU); c.fill()
    c.fillStyle = '#fff7ed'; c.beginPath(); rr(c, left, top, W, 70 * s, 4 * s); c.fill()
    c.fillStyle = '#fde68a'; c.fillRect(left, base - 10 * s, W, 10 * s)
    c.strokeStyle = '#fdba74'; c.lineWidth = 1.5 * s; c.beginPath(); rr(c, left, top, W, 70 * s, 4 * s); c.stroke()
    c.fillStyle = '#ea580c'; c.strokeStyle = '#c2410c'; c.lineWidth = 3 * s; c.lineJoin = 'round'
    c.beginPath(); c.moveTo(left - 12 * s, top + 2 * s); c.lineTo(x, top - 50 * s); c.lineTo(left + W + 12 * s, top + 2 * s); c.closePath()
    c.fill(); c.stroke()
    c.fillStyle = '#fef3c7'; c.strokeStyle = '#fff'; c.lineWidth = 2 * s
    c.beginPath(); c.arc(x, top - 18 * s, 10 * s, 0, TAU); c.fill(); c.stroke()
    drawBee(c, { x, y: top - 18 * s, dir: 1, phase: 1 }, now, 0.5 * Math.max(s, 0.7))
    for (const wx of [left + 14 * s, left + W - 44 * s]) {
      c.fillStyle = '#bae6fd'; c.strokeStyle = '#fff'; c.lineWidth = 2.5 * s
      c.beginPath(); rr(c, wx, top + 14 * s, 30 * s, 24 * s, 3 * s); c.fill(); c.stroke()
      c.beginPath(); c.moveTo(wx + 15 * s, top + 14 * s); c.lineTo(wx + 15 * s, top + 38 * s)
      c.moveTo(wx, top + 26 * s); c.lineTo(wx + 30 * s, top + 26 * s); c.stroke()
      c.fillStyle = '#b45309'; c.fillRect(wx - 2 * s, top + 39 * s, 34 * s, 5 * s)
      c.fillStyle = '#f472b6'; blob(c, [[wx + 5 * s, top + 38 * s, 3 * s], [wx + 15 * s, top + 37 * s, 3 * s], [wx + 25 * s, top + 38 * s, 3 * s]])
    }
    c.fillStyle = '#0284c7'; c.beginPath(); rr(c, x - 12 * s, base - 36 * s, 24 * s, 36 * s, [12 * s, 12 * s, 0, 0]); c.fill()
    c.fillStyle = '#facc15'; c.beginPath(); c.arc(x + 6 * s, base - 17 * s, 2 * s, 0, TAU); c.fill()
    c.fillStyle = '#fff'; c.strokeStyle = '#fdba74'; c.lineWidth = 1 * s
    c.beginPath(); rr(c, x - 22 * s, top + 8 * s, 44 * s, 16 * s, 4 * s); c.fill(); c.stroke()
    // too small to read on a phone's strip, so only the board shows there
    if (s >= 0.7) {
      c.fillStyle = '#c2410c'; c.font = `700 ${Math.round(10 * s)}px "Baloo 2", system-ui, sans-serif`
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TASKA', x, top + 16.5 * s)
      c.textBaseline = 'alphabetic'
    }
  }

  function bush(c, x) {
    const y = hillY(x) + 3 * s
    c.fillStyle = '#16a34a'; blob(c, [[x - 13 * s, y, 11 * s], [x, y - 6 * s, 14 * s], [x + 13 * s, y, 11 * s]])
    c.fillStyle = '#22c55e'; blob(c, [[x - 4 * s, y - 10 * s, 6 * s]])
    c.fillStyle = '#f9a8d4'; blob(c, [[x - 9 * s, y - 4 * s, 2 * s], [x + 6 * s, y - 12 * s, 2 * s], [x + 14 * s, y - 2 * s, 2 * s]])
  }

  // A picket fence along the top of the hill, open at the taska's door.
  function fence(c) {
    const gap = 22 * s, door = at(SCHOOL), open = 22 * s, a = at(0.01), b = at(0.99)
    c.fillStyle = '#fef3c7'; c.strokeStyle = '#d97706'; c.lineWidth = 1
    for (let fx = a; fx < b; fx += gap) {
      if (Math.abs(fx + 4 * s - door) < open) continue
      c.beginPath(); rr(c, fx, hillY(fx + 4 * s) - 14 * s, 8 * s, 22 * s, 3 * s); c.fill(); c.stroke()
    }
    c.lineWidth = 3 * s; c.beginPath()
    for (const [from, to] of [[a, door - open], [door + open, b]]) {
      c.moveTo(from, hillY(from) - 6 * s)
      for (let x = from; x < to; x += 10 * s) c.lineTo(x, hillY(x) - 6 * s)
      c.lineTo(to, hillY(to) - 6 * s)
    }
    c.stroke()
  }

  // Stepping stones from the taska's door down to the sandbox.
  function stones(c) {
    const dx = at(SCHOOL), dy = hillY(dx) + 8 * s, ex = at(0.55) - 8 * s, ey = gy(0.755)
    const n = Math.max(2, Math.round((ey - dy) / (14 * s)))
    c.fillStyle = '#f5f5f4'; c.strokeStyle = 'rgba(120, 113, 108, 0.35)'; c.lineWidth = 1
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      c.beginPath()
      c.ellipse(dx + (ex - dx) * t + Math.sin(t * 6) * 5 * s, dy + (ey - dy) * t, (5 + t * 5) * s, (2 + t * 1.8) * s, 0, 0, TAU)
      c.fill(); c.stroke()
    }
  }

  function flowers(c, now) {
    c.strokeStyle = '#15803d'; c.lineWidth = 1.5 * s; c.beginPath()
    const heads = FLOWERS.map((f) => {
      const x = at(f.fx), y = gy(f.fy), z = depth(f.fy), sway = Math.sin(now * 0.0015 + f.phase) * 1.5 * z
      c.moveTo(x, y); c.quadraticCurveTo(x, y - 6 * z, x + sway, y - 12 * z)
      return [x + sway, y - 12 * z, z, f.color]
    })
    c.stroke()
    // one fill per colour rather than per flower
    for (const col of PETALS) {
      c.fillStyle = col; c.beginPath()
      for (const [hx, hy, z, fc] of heads) {
        if (fc !== col) continue
        for (let p = 0; p < 5; p++) {
          const a = (p * TAU) / 5, x = hx + Math.cos(a) * 3.2 * z, y = hy + Math.sin(a) * 3.2 * z
          c.moveTo(x + 2.6 * z, y); c.arc(x, y, 2.6 * z, 0, TAU)
        }
      }
      c.fill()
    }
    c.fillStyle = '#f59e0b'; blob(c, heads.map(([hx, hy, z]) => [hx, hy, 2 * z]))
  }

  // A wooden A-frame swing with bunting and a child on it; x is the left post's top, base the ground.
  function swing(c, x, base, now) {
    const top = base - 140 * s
    c.save()
    c.fillStyle = 'rgba(20, 83, 45, 0.22)'; c.beginPath(); c.ellipse(x + 42 * s, base + 2 * s, 90 * s, 8 * s, 0, 0, TAU); c.fill()
    c.strokeStyle = '#b45309'; c.lineCap = 'round'; c.lineWidth = 8 * s
    c.beginPath()
    c.moveTo(x, top); c.lineTo(x - 35 * s, base); c.moveTo(x, top); c.lineTo(x + 15 * s, base)
    c.moveTo(x + 105 * s, top); c.lineTo(x + 70 * s, base); c.moveTo(x + 105 * s, top); c.lineTo(x + 120 * s, base)
    c.stroke()
    c.lineWidth = 10 * s; c.beginPath(); c.moveTo(x - 15 * s, top); c.lineTo(x + 120 * s, top); c.stroke()
    BUNTING.forEach((col, b) => {
      const bx = x + (5 + b * 18) * s, by = top + 2 * s
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + 14 * s, by); c.lineTo(bx + 7 * s, by + 16 * s); c.closePath()
      c.fillStyle = col; c.fill()
    })
    // the two ropes stay parallel, so the seat stays level as it swings
    const th = Math.sin(now * 0.0024) * 0.42, dx = Math.sin(th) * 95 * s, dy = Math.cos(th) * 95 * s
    c.strokeStyle = '#78350f'; c.lineWidth = 2.5 * s; c.beginPath()
    c.moveTo(x + 35 * s, top); c.lineTo(x + 35 * s + dx, top + dy)
    c.moveTo(x + 70 * s, top); c.lineTo(x + 70 * s + dx, top + dy)
    c.stroke()
    swinger(c, x + 52 * s + dx, top + dy, th)
    c.fillStyle = '#f97316'; c.beginPath(); rr(c, x + 28 * s + dx, top + dy, 48 * s, 8 * s, 3 * s); c.fill()
    c.restore()
  }

  // The child on the swing, seen from the front, leaning with the ropes and kicking.
  function swinger(c, x, y, th) {
    const z = 0.78 * s, kid = SWINGER, rope = (17.5 * s) / z, kick = th * 14
    const [la, ld] = look(x, y - 36 * z, 13)
    c.save(); c.translate(x, y); c.rotate(-th); c.scale(z, z)
    c.lineCap = 'round'
    c.strokeStyle = kid.pants; c.lineWidth = 6; c.beginPath()
    c.moveTo(-5, 2); c.lineTo(-6 + kick, 16); c.moveTo(5, 2); c.lineTo(6 + kick, 16); c.stroke()
    c.fillStyle = '#334155'; blob(c, [[-6 + kick, 18, 3.6], [6 + kick, 18, 3.6]])
    c.fillStyle = kid.shirt; c.beginPath(); rr(c, -10, -22, 20, 24, 7); c.fill()
    c.strokeStyle = kid.shirt; c.lineWidth = 4.5; c.beginPath()
    c.moveTo(-7, -18); c.lineTo(-rope, -30); c.moveTo(7, -18); c.lineTo(rope, -30); c.stroke()
    c.fillStyle = kid.skin; blob(c, [[-rope, -31, 3.2], [rope, -31, 3.2]])
    c.translate(0, -36)
    c.fillStyle = kid.hair; blob(c, [[-14, -6, 6], [14, -6, 6]])
    c.fillStyle = kid.skin; c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill()
    c.fillStyle = kid.hair; c.beginPath(); c.arc(0, -4.5, 13.5, Math.PI, TAU); c.fill()
    face(c, 13, 0, la, ld)
    c.restore()
  }

  // A slide: ladder on the right at x, chute curving down to the left, a child going down it.
  function slide(c, x, base, now) {
    const top = base - 115 * s
    c.save()
    c.fillStyle = 'rgba(20, 83, 45, 0.22)'; c.beginPath(); c.ellipse(x - 35 * s, base + 2 * s, 72 * s, 7 * s, 0, 0, TAU); c.fill()
    c.strokeStyle = '#0284c7'; c.lineWidth = 5 * s; c.lineCap = 'round'; c.beginPath()
    c.moveTo(x, top); c.lineTo(x + 15 * s, base); c.moveTo(x + 14 * s, top); c.lineTo(x + 29 * s, base)
    for (let r = 0; r < 4; r++) {
      const d = (25 + r * 22) * s, lean = (d / (115 * s)) * 15 * s
      c.moveTo(x + lean, top + d); c.lineTo(x + 14 * s + lean, top + d)
    }
    c.stroke()
    c.fillStyle = '#f59e0b'; c.beginPath(); rr(c, x - 16 * s, top - 2 * s, 34 * s, 10 * s, 3 * s); c.fill()
    c.beginPath()
    c.moveTo(x - 16 * s, top + 5 * s)
    c.bezierCurveTo(x - 45 * s, top + 45 * s, x - 75 * s, top + 90 * s, x - 95 * s, top + 115 * s)
    c.lineTo(x - 85 * s, top + 120 * s)
    c.bezierCurveTo(x - 65 * s, top + 95 * s, x - 35 * s, top + 52 * s, x - 8 * s, top + 14 * s)
    c.closePath(); c.fillStyle = '#e11d48'; c.fill()
    slider(c, x, top, now)
    c.restore()
  }

  // The child on the slide: waits at the top, whooshes down, sits a moment, then is gone
  // (back round to the ladder) before turning up at the top again.
  function slider(c, x, top, now) {
    const p = still ? 0.2 : ((now + 1800) % 5200) / 5200
    let u = 0, alpha = 1
    if (p < 0.08) alpha = p / 0.08
    else if (p < 0.3) u = 0
    else if (p < 0.5) u = ((p - 0.3) / 0.2) ** 2
    else if (p < 0.62) u = 1
    else if (p < 0.72) { u = 1; alpha = 1 - (p - 0.62) / 0.1 }
    else return
    const P = [[x - 16 * s, top + 5 * s], [x - 45 * s, top + 45 * s], [x - 75 * s, top + 90 * s], [x - 95 * s, top + 115 * s]]
    const v = 1 - u
    const at3 = (d) => v * v * v * P[0][d] + 3 * v * v * u * P[1][d] + 3 * v * u * u * P[2][d] + u * u * u * P[3][d]
    const slope = (d) => 3 * v * v * (P[1][d] - P[0][d]) + 6 * v * u * (P[2][d] - P[1][d]) + 3 * u * u * (P[3][d] - P[2][d])
    const bx = at3(0), by = at3(1), a = Math.atan2(slope(1), -slope(0))
    const z = 0.72 * s, kid = SLIDER, moving = p >= 0.3 && p < 0.5
    const [la, ld] = look(bx, by - 38 * z, 13, -1)
    // drawn facing right, then mirrored to face down the chute
    c.save(); c.globalAlpha = alpha; c.translate(bx, by); c.scale(-z, z); c.rotate(a)
    c.lineCap = 'round'
    c.strokeStyle = kid.pants; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -3); c.lineTo(16, -3); c.stroke()
    c.fillStyle = '#334155'; c.beginPath(); c.ellipse(19, -5, 4, 5, 0, 0, TAU); c.fill()
    c.rotate(-a * 0.65)
    c.fillStyle = kid.shirt; c.beginPath(); rr(c, -9, -26, 18, 24, 7); c.fill()
    c.strokeStyle = kid.shirt; c.lineWidth = 4.5; c.fillStyle = kid.skin
    if (moving) {
      c.beginPath(); c.moveTo(-2, -22); c.lineTo(-8, -36); c.moveTo(3, -22); c.lineTo(9, -37); c.stroke()
      blob(c, [[-8.5, -38, 3.2], [9.5, -39, 3.2]])
    } else {
      c.beginPath(); c.moveTo(2, -20); c.lineTo(9, -8); c.stroke()
      blob(c, [[9.5, -7, 3.2]])
    }
    c.translate(0, -38)
    c.fillStyle = kid.skin; c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill()
    c.fillStyle = kid.hair; c.beginPath(); c.arc(0, -4.5, 13.5, Math.PI, TAU); c.fill()
    face(c, 13, 1, la, ld, moving)
    c.restore()
  }

  // A round sandbox with a sandcastle, a bucket and a spade.
  function sandbox(c, x, y) {
    const rw = 87 * s, rh = 39 * s
    c.save()
    c.fillStyle = '#b45309'; c.beginPath(); c.ellipse(x, y, rw + 12 * s, rh + 8 * s, 0, 0, TAU); c.fill()
    c.fillStyle = '#d97706'; c.beginPath(); c.ellipse(x, y - 2 * s, rw + 8 * s, rh + 6 * s, 0, 0, TAU); c.fill()
    const sand = c.createRadialGradient(x, y, 10 * s, x, y, rw)
    sand.addColorStop(0, '#fef08a'); sand.addColorStop(0.6, '#fde047'); sand.addColorStop(1, '#eab308')
    c.fillStyle = sand; c.beginPath(); c.ellipse(x, y - 2 * s, rw - 2 * s, rh - 4 * s, 0, 0, TAU); c.fill()

    const cx = x - 12 * s, cy = y - 24 * s
    c.fillStyle = '#ca8a04'; c.beginPath(); rr(c, cx - 20 * s, cy, 40 * s, 24 * s, [4 * s, 4 * s, 0, 0]); c.fill()
    c.fillStyle = '#a16207'; c.beginPath()
    rr(c, cx - 26 * s, cy + 6 * s, 12 * s, 18 * s, [3 * s, 3 * s, 0, 0]); rr(c, cx + 14 * s, cy + 6 * s, 12 * s, 18 * s, [3 * s, 3 * s, 0, 0])
    c.fill()
    c.fillStyle = '#ca8a04'; c.fillRect(cx - 16 * s, cy - 5 * s, 8 * s, 6 * s); c.fillRect(cx + 8 * s, cy - 5 * s, 8 * s, 6 * s)
    c.strokeStyle = '#475569'; c.lineWidth = 1.5 * s; c.beginPath(); c.moveTo(cx, cy - 5 * s); c.lineTo(cx, cy - 22 * s); c.stroke()
    c.fillStyle = '#ef4444'; c.beginPath()
    c.moveTo(cx, cy - 22 * s); c.lineTo(cx + 12 * s, cy - 17 * s); c.lineTo(cx, cy - 12 * s); c.closePath(); c.fill()

    const bx = x + 38 * s, by = y - 4 * s
    c.fillStyle = '#3b82f6'; c.beginPath()
    c.moveTo(bx - 8 * s, by - 12 * s); c.lineTo(bx + 8 * s, by - 12 * s); c.lineTo(bx + 6 * s, by + 6 * s); c.lineTo(bx - 6 * s, by + 6 * s)
    c.closePath(); c.fill()
    c.strokeStyle = '#1d4ed8'; c.lineWidth = 2 * s; c.beginPath(); c.arc(bx, by - 12 * s, 7 * s, Math.PI, 0); c.stroke()
    c.strokeStyle = '#f59e0b'; c.lineWidth = 3.5 * s; c.beginPath(); c.moveTo(bx - 14 * s, by - 2 * s); c.lineTo(bx - 22 * s, by - 18 * s); c.stroke()
    c.fillStyle = '#f59e0b'; c.beginPath(); rr(c, bx - 25 * s, by - 22 * s, 6 * s, 6 * s, 2 * s); c.fill()
    c.restore()
  }

  // The beach ball rolls off whenever a child walks into it.
  function moveBall(k) {
    const r = 9 * s, lo = at(0.04) + r, hi = at(0.96) - r
    if (ball.x == null) ball.x = at(0.26)
    if (k) {
      for (const kid of kids) {
        if (kid.walking && Math.abs(kid.x - ball.x) < 16 * s && Math.sign(ball.x - kid.x) === kid.facing) ball.vx = kid.v * 1.9
      }
      ball.x += ball.vx * k; ball.vx *= Math.pow(0.975, k)
      if (ball.x < lo) ball.vx = Math.abs(ball.vx) * 0.6
      if (ball.x > hi) ball.vx = -Math.abs(ball.vx) * 0.6
      ball.spin += (ball.vx * k) / r
    }
    ball.x = clamp(ball.x, lo, hi)
  }
  function drawBall(c) {
    const r = 9 * s, x = ball.x, y = gy(BALL_ROW) - r
    c.fillStyle = 'rgba(15, 23, 42, 0.14)'; c.beginPath(); c.ellipse(x, y + r + s, r, r * 0.3, 0, 0, TAU); c.fill()
    c.save(); c.translate(x, y); c.rotate(ball.spin)
    ;['#ef4444', '#fff', '#3b82f6', '#fff', '#facc15', '#fff'].forEach((col, j) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, (j * TAU) / 6, ((j + 1) * TAU) / 6); c.closePath(); c.fill()
    })
    c.restore()
    c.strokeStyle = 'rgba(15, 23, 42, 0.2)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke()
    c.fillStyle = 'rgba(255, 255, 255, 0.5)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.25, 0, TAU); c.fill()
  }

  // One child, drawn facing right and mirrored when walking left. The feet are at (0, 0).
  function drawKid(c, kid, now, greeting) {
    const sc = kid.size * s, f = kid.facing
    const waving = now < kid.waveUntil
    const bob = kid.walking ? -Math.abs(Math.sin(kid.step)) * 3 : 0
    const lift = kid.walking ? Math.sin(kid.step) * 4 : 0
    c.save(); c.translate(kid.x, kid.y); c.scale(sc * f, sc)
    c.fillStyle = 'rgba(15, 23, 42, 0.14)'; c.beginPath(); c.ellipse(0, 5, 26, 8, 0, 0, TAU); c.fill()
    c.translate(0, bob)
    c.lineCap = 'round'

    // the back hand holds a balloon, or the kite's string (drawn later, over everything)
    if (kid.kite) kid.hand = [kid.x - 12 * sc * f, kid.y + (bob - 28) * sc]
    else {
      const bx = -24 + Math.sin(now * 0.003 + kid.home * 9) * 6, by = -92
      c.strokeStyle = '#94a3b8'; c.lineWidth = 1.5
      c.beginPath(); c.moveTo(-12, -28); c.quadraticCurveTo(-18, -60, bx, by + 18); c.stroke()
      c.fillStyle = kid.balloon; c.beginPath(); c.ellipse(bx, by, 14, 18, 0, 0, TAU); c.fill()
      c.fillStyle = 'rgba(255, 255, 255, 0.6)'; c.beginPath(); c.ellipse(bx - 4, by - 6, 4, 7, -0.4, 0, TAU); c.fill()
    }

    // feet, stepping in turn
    for (const [x, up] of [[-8, lift], [8, -lift]]) {
      const y = Math.min(0, up)
      c.fillStyle = kid.pants; c.beginPath(); c.arc(x, -6 + y, 6, 0, TAU); c.fill()
      c.fillStyle = '#334155'; c.beginPath(); c.ellipse(x + 2, -1 + y, 7, 4, 0, 0, TAU); c.fill()
    }

    // body: a dress for the girl, a little bee costume — wings and stripes — for the toddler
    if (kid.kind === 'bee') {
      c.fillStyle = 'rgba(255, 255, 255, 0.85)'; c.strokeStyle = 'rgba(30, 41, 59, 0.25)'; c.lineWidth = 1
      c.beginPath(); c.ellipse(-13, -38, 7, 11, -0.6, 0, TAU); c.fill(); c.stroke()
      c.beginPath(); c.ellipse(-8, -42, 6, 9, -0.2, 0, TAU); c.fill(); c.stroke()
    }
    c.fillStyle = kid.shirt; c.beginPath()
    if (kid.kind === 'girl') { c.moveTo(0, -42); c.lineTo(-18, -10); c.quadraticCurveTo(0, -6, 18, -10); c.closePath() }
    else rr(c, -14, -38, 28, 30, 8)
    c.fill()
    if (kid.kind === 'bee') {
      c.save(); c.clip(); c.fillStyle = '#3f2a14'; c.fillRect(-14, -29, 28, 4.5); c.fillRect(-14, -19, 28, 4.5); c.restore()
    }

    // the back hand, then the free arm, which waves
    c.strokeStyle = kid.shirt; c.lineWidth = 5
    c.beginPath(); c.moveTo(-7, -34); c.lineTo(-12, -28); c.stroke()
    c.fillStyle = kid.skin; c.beginPath(); c.arc(-12, -28, 3.5, 0, TAU); c.fill()
    c.save(); c.translate(8, -34); c.rotate(waving ? -2.5 + Math.sin(now * 0.015) * 0.45 : -0.35)
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 13); c.stroke()
    c.beginPath(); c.arc(0, 15, 3.5, 0, TAU); c.fill()
    c.restore()

    // head: a tudung for the girl, a hood with antennae for the toddler, a cap for the boy
    c.save(); c.translate(0, -52)
    let fr = 16, fy = 0
    if (kid.kind === 'girl' || kid.kind === 'bee') {
      fr = 13.5; fy = 1.5
      if (kid.kind === 'bee') {
        c.strokeStyle = '#3f2a14'; c.lineWidth = 1.8; c.fillStyle = '#3f2a14'; c.beginPath()
        c.moveTo(-6, -16); c.quadraticCurveTo(-8, -26, -12, -28); c.moveTo(6, -16); c.quadraticCurveTo(8, -26, 12, -28); c.stroke()
        blob(c, [[-12, -28, 2.6], [12, -28, 2.6]])
      }
      c.fillStyle = kid.hat; c.beginPath(); c.arc(0, -1, 19, 0, TAU)
      if (kid.kind === 'girl') { c.moveTo(-19, -4); c.quadraticCurveTo(-22, 22, 0, 24); c.quadraticCurveTo(22, 22, 19, -4); c.closePath() }
      c.fill()
    }
    c.fillStyle = kid.skin; c.beginPath(); c.arc(0, fy, fr, 0, TAU); c.fill()
    if (fr < 16) { c.strokeStyle = 'rgba(15, 23, 42, 0.12)'; c.lineWidth = 1.5; c.stroke() }
    const [la, ld] = look(kid.x, kid.y - 52 * sc, fr, f)
    face(c, fr, fy, la, ld)
    if (kid.kind === 'boy') {
      c.fillStyle = kid.hat
      c.beginPath(); c.arc(0, -7, 17, Math.PI, TAU); c.fill()
      c.beginPath(); c.ellipse(11, -7.5, 12, 3.5, 0.15, 0, TAU); c.fill()
    }
    c.restore()
    c.restore()

    // what they say when waving, kept upright and at a readable size
    if (waving && greeting) {
      const tip = kid.y + (bob - 82) * sc
      c.save()
      c.font = `600 ${Math.round(11 * Math.max(s, 1))}px Inter, system-ui, sans-serif`
      const tw = c.measureText(greeting).width + 16
      c.fillStyle = '#fff'; c.strokeStyle = '#e2e8f0'; c.lineWidth = 1
      c.beginPath(); rr(c, kid.x - tw / 2, tip - 27, tw, 22, 8); c.fill(); c.stroke()
      c.beginPath(); c.moveTo(kid.x - 4, tip - 5.5); c.lineTo(kid.x + 4, tip - 5.5); c.lineTo(kid.x, tip); c.closePath(); c.fill()
      c.fillStyle = '#1e293b'; c.textAlign = 'center'; c.fillText(greeting, kid.x, tip - 12)
      c.restore()
    }
  }

  // A butterfly wandering over the lawn on its own.
  function butterfly(c, b, now) {
    const t = now * 0.0006 + b.phase, z = Math.max(s, 0.6)
    const x = at(b.fx) + Math.sin(t) * sw * 0.1 + Math.sin(t * 2.7) * sw * 0.025
    const y = gy(b.fy) + Math.sin(t * 1.9) * sh * 0.05
    const flap = Math.abs(Math.cos(now * 0.02 + b.phase))
    c.save(); c.translate(x, y)
    c.save(); c.scale(0.25 + 0.75 * flap, 1)
    c.fillStyle = b.a
    for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * 6 * z, -4 * z, 6 * z, 7.5 * z, d * 0.3, 0, TAU); c.fill() }
    c.fillStyle = b.b
    for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * 4.5 * z, 4 * z, 4 * z, 5 * z, -d * 0.3, 0, TAU); c.fill() }
    c.restore()
    c.fillStyle = '#1e293b'; c.beginPath(); c.ellipse(0, 0, 1.6 * z, 6 * z, 0, 0, TAU); c.fill()
    c.strokeStyle = '#1e293b'; c.lineWidth = 0.8 * z; c.beginPath()
    c.moveTo(0, -5 * z); c.lineTo(-3 * z, -10 * z); c.moveTo(0, -5 * z); c.lineTo(3 * z, -10 * z); c.stroke()
    c.restore()
  }

  // A bee facing b.dir, about 22px long at z = 1.
  function drawBee(c, b, now, z) {
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.05 + b.phase))
    c.save(); c.translate(b.x, b.y + Math.sin(now * 0.006 + b.phase) * 2 * z); c.scale(b.dir * z, z)
    c.fillStyle = 'rgba(255, 255, 255, 0.85)'; c.strokeStyle = 'rgba(30, 41, 59, 0.3)'; c.lineWidth = 0.8
    c.beginPath(); c.ellipse(-1, -6, 4.5, 7 * flap, -0.35, 0, TAU); c.fill(); c.stroke()
    c.beginPath(); c.ellipse(3, -5.5, 4, 6 * flap, 0.35, 0, TAU); c.fill(); c.stroke()
    c.fillStyle = '#3f2a14'; c.beginPath(); c.moveTo(-8, -1.5); c.lineTo(-11.5, 0); c.lineTo(-8, 1.5); c.fill()
    c.fillStyle = '#facc15'; c.beginPath(); c.ellipse(0, 0, 8, 5.5, 0, 0, TAU); c.fill()
    c.save(); c.clip(); c.fillStyle = '#3f2a14'; c.fillRect(-4.5, -6, 2.6, 12); c.fillRect(0.5, -6, 2.6, 12); c.restore()
    c.fillStyle = '#3f2a14'; c.beginPath(); c.arc(7.5, -0.5, 3.6, 0, TAU); c.fill()
    c.fillStyle = '#fff'; c.beginPath(); c.arc(8.6, -1.4, 1.1, 0, TAU); c.fill()
    c.strokeStyle = '#3f2a14'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(8, -3.5); c.quadraticCurveTo(9, -7, 11, -7.5); c.stroke()
    c.restore()
  }

  function frame(now) {
    raf = 0
    const k = last ? Math.min((now - last) / 16.7, 3) : 1
    last = now
    draw(now, k)
    if (onScreen) raf = requestAnimationFrame(frame)
  }

  const ro = new ResizeObserver(resize)
  ro.observe(cv)
  if (still) {
    // one still picture, redrawn only when the page moves under it
    const redraw = () => draw(performance.now(), 0)
    window.addEventListener('scroll', redraw, { passive: true })
    return () => { ro.disconnect(); window.removeEventListener('scroll', redraw) }
  }
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting
    if (onScreen && !raf) { last = 0; raf = requestAnimationFrame(frame) }
  })
  io.observe(cv)
  window.addEventListener('pointermove', onMove, { passive: true })
  cv.addEventListener('pointerdown', onDown)
  return () => {
    cancelAnimationFrame(raf); raf = 0; onScreen = false
    ro.disconnect(); io.disconnect()
    window.removeEventListener('pointermove', onMove)
    cv.removeEventListener('pointerdown', onDown)
  }
}
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" class="absolute inset-0 block w-full h-full select-none" />
</template>
