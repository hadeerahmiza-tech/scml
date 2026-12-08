import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { prisma } from '../utils/prisma'
import { getFile } from './storage'
import { brandShades } from '~~/utils/brand'

/**
 * The official receipt for an approved payment, as a PDF — the layout of receipt.html,
 * drawn with pdf-lib so it runs anywhere Node does (no headless browser on Vercel).
 *
 * Everything branch-specific — logo, name, address, phone, colour — comes from the
 * branch that issued the invoice, not from whoever downloads it. An invoice is raised at
 * the branch the child attended that month and stays there if they move, so a child at
 * branch A in January and branch B in February gets an A receipt and a B receipt.
 */

const MM = 72 / 25.4
const W = 210 * MM, H = 297 * MM
const PAD = 16 * MM
const RIGHT = W - PAD

const METHODS: Record<string, string> = {
  DUITNOW: 'DuitNow', FPX: 'Online banking / FPX', EWALLET: 'E-wallet', CARD: 'Card', BANK_TRANSFER: 'Bank transfer',
}

const hex = (h: string): RGB => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  return rgb(r, g, b)
}
const INK = hex('#2B2118'), HEAD = hex('#3A1E0B'), MUTED = hex('#7A6A5C'), LINE = hex('#EFE6D6')
const GREEN = hex('#1F8A4C'), GREEN_SOFT = hex('#E6F5EC'), WHITE = rgb(1, 1, 1)

/**
 * Logos by file id, so printing a run of receipts does not fetch the same logo from
 * storage each time. A replaced logo is a new file with a new id, so nothing goes stale.
 */
const logoCache = new Map<number, Uint8Array>()
async function logoBytes(file: { id: number; path: string; url: string | null }) {
  const hit = logoCache.get(file.id)
  if (hit) return hit
  const bytes = new Uint8Array(await getFile(file.path, file.url))
  if (logoCache.size >= 20) logoCache.delete(logoCache.keys().next().value!)
  logoCache.set(file.id, bytes)
  return bytes
}

const money = (n: number) => 'RM ' + n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const longDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })
const monthYear = (m: number, y: number) =>
  new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const programLabel = (p?: string | null) =>
  p ? p.split('_').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ') : ''

/** The payment with everything a receipt prints. 404 unless it was approved and numbered. */
export async function loadReceipt(paymentId: number) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      invoice: {
        include: {
          items: { orderBy: { id: 'asc' } },
          payments: { where: { status: 'APPROVED' } },
          child: { include: { classroom: true, guardians: true } },
          centre: { include: { logo: true } },
        },
      },
    },
  })
  if (!payment || payment.status !== 'APPROVED' || !payment.receipt_no)
    throw createError({ statusCode: 404, message: 'That receipt was not found.' })
  return payment
}

type Receipt = Awaited<ReturnType<typeof loadReceipt>>

export async function renderReceiptPdf(p: Receipt): Promise<Uint8Array> {
  const inv = p.invoice, centre = inv.centre, child = inv.child
  const shades = brandShades(centre.brand_color)
  const BASE = hex(shades.base), DARK = hex(shades[700]), TINT = hex(shades[50]), ON_BASE = hex(shades.onBase)

  // Who paid: the person who reported it, else the billing (then primary) guardian.
  const submitter = p.submitted_by
    ? await prisma.user.findUnique({ where: { id: p.submitted_by }, select: { full_name: true } })
    : null
  const g = child.guardians
  const payer = submitter?.full_name
    ?? (g.find((x) => x.is_billing) ?? g.find((x) => x.is_primary) ?? g[0])?.name ?? '—'

  // As it stood when this receipt was issued: later payments are not this receipt's business.
  const approvedAt = p.approved_at ?? p.created_at
  const paidSoFar = inv.payments
    .filter((x) => (x.approved_at ?? x.created_at) <= approvedAt)
    .reduce((n, x) => n + Number(x.amount), 0)
  const amount = Number(p.amount)
  const previously = paidSoFar - amount
  const subtotal = Number(inv.subtotal), total = Number(inv.total)
  const balance = Math.max(0, total - paidSoFar)

  const doc = await PDFDocument.create()
  doc.setTitle(`Receipt ${p.receipt_no}`)
  doc.setAuthor(centre.name)
  doc.setCreator('Si Comel')
  const page = doc.addPage([W, H])
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  // ---- drawing helpers. `y` is measured from the top of the page, as in the HTML. ----
  /** The standard fonts are WinAnsi only; anything else would throw, so it prints as "?". */
  const safe = (font: PDFFont, s: string) => [...String(s ?? '')].map((ch) => {
    try { font.encodeText(ch); return ch } catch { return '?' }
  }).join('')
  const text = (s: string, x: number, y: number, size: number, font: PDFFont, color: RGB = INK) =>
    page.drawText(safe(font, s), { x, y: H - y - size * 0.8, size, font, color })
  const width = (s: string, size: number, font: PDFFont) => font.widthOfTextAtSize(safe(font, s), size)
  const textRight = (s: string, xr: number, y: number, size: number, font: PDFFont, color: RGB = INK) =>
    text(s, xr - width(s, size, font), y, size, font, color)
  const rect = (x: number, y: number, w: number, h: number, color: RGB) =>
    page.drawRectangle({ x, y: H - y - h, width: w, height: h, color })
  const hline = (x1: number, x2: number, y: number, thickness: number, color: RGB) =>
    page.drawLine({ start: { x: x1, y: H - y }, end: { x: x2, y: H - y }, thickness, color })
  const pill = (x: number, y: number, w: number, h: number, color: RGB) => {
    rect(x + h / 2, y, w - h, h, color)
    page.drawCircle({ x: x + h / 2, y: H - y - h / 2, size: h / 2, color })
    page.drawCircle({ x: x + w - h / 2, y: H - y - h / 2, size: h / 2, color })
  }
  const wrap = (s: string, size: number, font: PDFFont, max: number) =>
    String(s || '').split(/\r?\n/).flatMap((para) => {
      const out: string[] = []
      let line = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word
        if (line && width(next, size, font) > max) { out.push(line); line = word } else line = next
      }
      return line ? [...out, line] : out
    })

  // ---- top band ----
  const bandH = 30 * MM
  rect(0, 0, W, bandH, BASE)
  text('RECEIPT', PAD, 9 * MM, 22, bold, ON_BASE)
  text('RESIT RASMI', PAD, 9 * MM + 25, 9, bold, ON_BASE)
  textRight('Receipt No.', RIGHT, 10 * MM, 9, bold, ON_BASE)
  textRight(p.receipt_no!, RIGHT, 10 * MM + 13, 12, bold, ON_BASE)

  // ---- logo + branch ----
  let y = bandH + 8 * MM
  const logoRaw = centre.logo
    ? await logoBytes(centre.logo).catch(() => null)
    : await useStorage('assets:server').getItemRaw('default-logo.png').catch(() => null)
  let logoH = 0
  if (logoRaw) {
    const bytes = new Uint8Array(logoRaw as ArrayBufferLike)
    const isPng = bytes[0] === 0x89
    const img = await (isPng ? doc.embedPng(bytes) : doc.embedJpg(bytes)).catch(() => null)
    if (img) {
      const s = Math.min((46 * MM) / img.width, (20 * MM) / img.height)
      logoH = img.height * s
      page.drawImage(img, { x: PAD, y: H - y - logoH, width: img.width * s, height: logoH })
    }
  }
  let cy = y
  textRight(centre.name, RIGHT, cy, 11.5, bold, HEAD); cy += 16
  const contact = [...wrap(centre.address || '', 9, reg, 75 * MM), ...(centre.phone ? [centre.phone] : [])]
  for (const l of contact) { textRight(l, RIGHT, cy, 9, reg, MUTED); cy += 13 }
  y = Math.max(y + logoH, cy) + 5 * MM
  hline(PAD, RIGHT, y, 1.5, BASE)

  // ---- received from + total ----
  y += 7 * MM
  text('RECEIVED FROM', PAD, y, 8, bold, DARK)
  textRight('TOTAL PAID', RIGHT, y, 8, bold, DARK)
  const nameLines = wrap(payer, 17, bold, 105 * MM).slice(0, 2)
  nameLines.forEach((l, i) => text(l, PAD, y + 14 + i * 20, 17, bold, HEAD))
  const amt = money(amount).replace('RM ', '')
  textRight(amt, RIGHT, y + 12, 24, bold, HEAD)
  textRight('RM ', RIGHT - width(amt, 24, bold) - 2, y + 20, 13, bold, DARK)

  const paidW = width('PAID', 8.5, bold) + 7 * MM
  pill(RIGHT - paidW, y + 44, paidW, 15, GREEN_SOFT)
  textRight('PAID', RIGHT - 3.5 * MM, y + 48, 8.5, bold, GREEN)
  textRight(longDate(approvedAt), RIGHT, y + 66, 9, reg, INK)
  textRight('Issued: ', RIGHT - width(longDate(approvedAt), 9, reg), y + 66, 9, bold, MUTED)

  let ly = y + 14 + nameLines.length * 20 + 6
  const childRows: [string, string][] = [
    ['Child', child.full_name],
    ['Class / Program', [child.classroom?.name, programLabel(child.classroom?.program ?? child.program)].filter(Boolean).join(' · ') || '—'],
  ]
  for (const [k, v] of childRows) {
    text(k, PAD, ly, 9.5, reg, MUTED)
    text(v, PAD + 30 * MM, ly, 9.5, bold, INK)
    ly += 15
  }
  y = Math.max(ly, y + 80) + 6 * MM

  // ---- items ----
  const rowPad = 3.2 * MM
  rect(PAD, y, RIGHT - PAD, 8 * MM, DARK)
  text('Description', PAD + 4 * MM, y + 2.6 * MM, 8.5, bold, WHITE)
  textRight('Amount', RIGHT - 4 * MM, y + 2.6 * MM, 8.5, bold, WHITE)
  y += 8 * MM
  for (const it of inv.items) {
    const lines = wrap(it.label, 9.6, bold, 120 * MM)
    lines.forEach((l, i) => text(l, PAD + 4 * MM, y + rowPad + i * 12, 9.6, bold, HEAD))
    textRight(money(Number(it.amount)), RIGHT - 4 * MM, y + rowPad, 9.6, reg, INK)
    y += rowPad * 2 + lines.length * 12 - 2
    hline(PAD, RIGHT, y, 1, LINE)
  }

  // ---- totals ----
  const tx = RIGHT - 85 * MM
  y += 4 * MM
  const totalRow = (label: string, value: string, opts: { color?: RGB; strong?: boolean } = {}) => {
    const f = opts.strong ? bold : reg
    text(label, tx + 4 * MM, y, 9.6, f, INK)
    textRight(value, RIGHT - 4 * MM, y, 9.6, f, opts.color ?? INK)
    y += 15
  }
  if (subtotal !== total) {
    totalRow('Subtotal', money(subtotal))
    totalRow(subtotal > total ? 'Discount' : 'Adjustment',
      (subtotal > total ? '- ' : '+ ') + money(Math.abs(subtotal - total)), { color: subtotal > total ? GREEN : INK })
  }
  totalRow('Invoice total', money(total))
  if (previously > 0.005) totalRow('Previously paid', '- ' + money(previously))
  y += 2
  hline(tx, RIGHT, y, 1.5, LINE)
  y += 3 * MM
  text('Received', tx + 4 * MM, y + 3, 10, bold, INK)
  textRight(money(amount), RIGHT - 4 * MM, y, 15, bold, HEAD)
  y += 22
  if (balance > 0.005) totalRow('Balance outstanding', money(balance), { strong: true, color: DARK })

  // ---- payment details + notes ----
  y += 7 * MM
  const colR = PAD + (RIGHT - PAD) / 2 + 6 * MM
  text('Payment Method', PAD, y, 10, bold, HEAD)
  text('Notes', colR, y, 10, bold, HEAD)
  y += 15
  const method = METHODS[p.method] ?? p.method
  const mw = width(method, 9.5, bold) + 7 * MM
  rect(PAD, y, mw, 6.5 * MM, TINT)
  page.drawRectangle({ x: PAD, y: H - y - 6.5 * MM, width: mw, height: 6.5 * MM, borderColor: BASE, borderWidth: 0.75 })
  text(method, PAD + 3.5 * MM, y + 1.9 * MM, 9.5, bold, INK)

  let ny = y
  for (const para of [
    'This is a computer-generated receipt. No signature is required.',
    'Please keep this receipt for your records. For enquiries, contact the centre office and quote the receipt number.',
  ]) {
    for (const l of wrap(para, 8.8, reg, RIGHT - colR)) { text(l, colR, ny, 8.8, reg, MUTED); ny += 12.5 }
    ny += 4
  }

  let dy = y + 6.5 * MM + 4 * MM
  const details: [string, string][] = [
    ['Billing Period', monthYear(inv.period_month, inv.period_year)],
    ['Invoice No.', inv.invoice_no],
    ['Bank Reference', p.reference],
    ['Paid On', longDate(p.paid_at)],
  ]
  for (const [k, v] of details) {
    text(k, PAD, dy, 9.3, reg, MUTED)
    const lines = wrap(v, 9.3, bold, colR - PAD - 34 * MM)
    lines.forEach((l, i) => text(l, PAD + 30 * MM, dy + i * 12, 9.3, bold, INK))
    dy += Math.max(1, lines.length) * 12 + 3
  }
  y = Math.max(dy, ny) + 10 * MM

  // ---- thank you ----
  text('THANK YOU  ·', PAD, y, 12, bold, HEAD)
  text('TERIMA KASIH', PAD + width('THANK YOU  ·', 12, bold) + 6, y, 12, bold, DARK)
  pill(PAD, y + 18, 40 * MM, 1.6 * MM, BASE)

  // ---- footer ----
  const fy = H - 14 * MM
  hline(0, W, fy, 1, LINE)
  text(`${centre.name} · ${centre.code}`, PAD, fy + 5 * MM, 7.8, reg, MUTED)
  textRight('Page 1 of 1', RIGHT, fy + 5 * MM, 7.8, reg, MUTED)

  return doc.save()
}
