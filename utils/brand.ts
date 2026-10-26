/**
 * A branch's one chosen colour, turned into the handful of shades the screens and the
 * receipt need. Auto-imported on the client; server code imports it from ~~/utils/brand.
 *
 * The colour is whatever a super admin picked, so nothing here may assume it is dark
 * enough to carry text. `700` — the shade primary buttons and links use — is darkened
 * until white text on it passes WCAG AA, the same rule the hand-tuned orange-700 was
 * chosen by. Pick yellow and the buttons come out mustard, but stay readable.
 *
 * The secondary "honey" family (highlights, soft chips, avatar backgrounds) and the dark
 * heading ink are derived from the same colour, so a branch reads as one colour
 * throughout. Red and green are left alone — they mean danger and success everywhere.
 */
export const DEFAULT_BRAND = '#EF7027'
const INK = '#2E1A0E'

type RGB = [number, number, number]
const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]

export const isBrandColor = (v: unknown): v is string =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

const parse = (hex: string): RGB =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const toHex = (c: RGB) => '#' + c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
const mix = (c: RGB, to: RGB, t: number) => c.map((n, i) => n + (to[i] - n) * t) as RGB

function luminance(c: RGB) {
  const [r, g, b] = c.map((n) => {
    const s = n / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const contrastWithWhite = (c: RGB) => contrast(c, WHITE)


/** The lightest darkening of `c`, from `start` up, that reaches `ratio` against `bg`. */
function darkenUntil(c: RGB, bg: RGB, ratio: number, start: number) {
  let t = start
  while (t < 0.9 && contrast(mix(c, BLACK, t), bg) < ratio) t += 0.05
  return { t, color: mix(c, BLACK, t) }
}

export function brandShades(hex?: string | null) {
  const base = parse(isBrandColor(hex) ? hex : DEFAULT_BRAND)
  const { t, color: c700 } = darkenUntil(base, WHITE, 4.5, 0.2)
  const honey100 = mix(base, WHITE, 0.82)
  return {
    base: toHex(base),
    600: toHex(mix(base, BLACK, t / 2)),
    700: toHex(c700),
    50: toHex(mix(base, WHITE, 0.9)),
    /** barely-there tint for a whole page background */
    canvas: toHex(mix(base, WHITE, 0.96)),
    /** the secondary accent: fills, borders, bars */
    honey: toHex(mix(base, WHITE, 0.3)),
    'honey-100': toHex(honey100),
    'honey-50': toHex(mix(base, WHITE, 0.93)),
    /** text on honey-100 chips and notices, AA against it */
    'warning-700': toHex(darkenUntil(base, honey100, 4.5, 0.3).color),
    /** headings: near-black, leaning towards the branch colour */
    ink: toHex(mix(base, BLACK, 0.8)),
    /**
     * Text on a solid band of the base colour — the receipt's header, all large bold
     * type. White unless the colour is genuinely pale: the group's own orange is 2.9:1
     * and reads fine there, while yellow or pastel would not.
     */
    onBase: contrastWithWhite(base) >= 2.5 ? '#FFFFFF' : INK,
  }
}

/**
 * The CSS variables tailwind.config.js reads for the sc-orange, honey and ink colours,
 * plus main.css's parent-screen background, as "r g b" triplets so Tailwind's opacity modifiers
 * (sc-orange/70) keep working. Null for a branch with no colour of its own, which leaves
 * main.css's defaults in charge.
 */
export function brandCssVars(hex?: string | null) {
  if (!isBrandColor(hex)) return null
  const s = brandShades(hex)
  const triplet = (h: string) => parse(h).join(' ')
  return [
    `--sc-orange:${triplet(s.base)}`,
    `--sc-orange-600:${triplet(s[600])}`,
    `--sc-orange-700:${triplet(s[700])}`,
    `--sc-orange-50:${triplet(s[50])}`,
    `--sc-family-canvas:${triplet(s.canvas)}`,
    `--sc-honey:${triplet(s.honey)}`,
    `--sc-honey-100:${triplet(s['honey-100'])}`,
    `--sc-honey-50:${triplet(s['honey-50'])}`,
    `--sc-warning-700:${triplet(s['warning-700'])}`,
    `--sc-ink:${triplet(s.ink)}`,
  ].join(';')
}
