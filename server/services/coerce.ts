import type { Col } from './importSpec'

/** Excel gives dates back as a Date, a serial number, or a string. Handle all three. */
export function toDate(v: any): Date | null {
  if (v == null || v === '') return null
  if (v instanceof Date) return isNaN(+v) ? null : new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()))
  if (typeof v === 'number') {
    // Excel serial: days since 1899-12-30
    const ms = Math.round((v - 25569) * 86400 * 1000)
    const d = new Date(ms)
    return isNaN(+d) ? null : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  }
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)      // DD/MM/YYYY
  if (m) return mk(+m[3], +m[2], +m[1])
  m = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/)          // YYYY-MM-DD
  if (m) return mk(+m[1], +m[2], +m[3])
  const d = new Date(s)
  return isNaN(+d) ? null : new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}
function mk(y: number, mo: number, da: number) {
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return null
  const d = new Date(Date.UTC(y, mo - 1, da))
  // rejects 30 February and friends, which JS would otherwise roll forward
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === da ? d : null
}

export function clean(v: any): string {
  if (v == null) return ''
  if (typeof v === 'object' && 'text' in v) v = (v as any).text      // rich text / hyperlink cells
  if (typeof v === 'object' && 'result' in v) v = (v as any).result  // formula cells
  return String(v).replace(/ /g, ' ').trim()
}

export function toPhone(v: any): string {
  const s = clean(v).replace(/[^\d+]/g, '')
  if (!s) return ''
  if (s.startsWith('+')) return s
  if (s.startsWith('0')) return '+60' + s.slice(1)
  if (s.startsWith('60')) return '+' + s
  return s
}

export function toIdNo(v: any): string {
  // A MyKid re-typed as a number loses its dashes and any leading zero
  let s = clean(v)
  if (/^\d{11,12}$/.test(s)) {
    s = s.padStart(12, '0')
    return `${s.slice(0, 6)}-${s.slice(6, 8)}-${s.slice(8)}`
  }
  return s
}

export function toYesNo(v: any): boolean | null {
  const s = clean(v).toUpperCase()
  if (['YES', 'Y', 'TRUE', '1', 'YA'].includes(s)) return true
  if (['NO', 'N', 'FALSE', '0', 'TIDAK'].includes(s)) return false
  return null
}

export const CLEAR = '--CLEAR--'

/** Coerce one cell per its column spec. Returns the value or an error message. */
export function coerceCell(col: Col, raw: any): { value?: any; error?: string; clear?: boolean } {
  const s = clean(raw)
  if (s === CLEAR) return { clear: true, value: null }
  if (s === '') {
    if (col.required) return { error: `This column is required` }
    return { value: undefined }
  }
  switch (col.type) {
    case 'date': {
      const d = toDate(raw)
      if (!d) return { error: `"${s}" is not a real date — use DD/MM/YYYY` }
      return { value: d }
    }
    case 'int': {
      const n = Number(s)
      if (!Number.isFinite(n) || !Number.isInteger(n)) return { error: `"${s}" is not a whole number` }
      return { value: n }
    }
    case 'enum': {
      const up = s.toUpperCase().replace(/[\s-]+/g, '_')
      if (!col.options?.includes(up))
        return { error: `"${s}" is not valid. Use one of: ${col.options?.join(', ')}` }
      return { value: up }
    }
    case 'yesno': {
      const b = toYesNo(s)
      if (b === null) return { error: `"${s}" is not valid. Use YES or NO` }
      return { value: b }
    }
    case 'email': {
      const e = s.toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return { error: `"${s}" is not a valid email address` }
      return { value: e }
    }
    case 'phone': {
      const p = toPhone(s)
      if (p.replace(/\D/g, '').length < 9) return { error: `"${s}" does not look like a phone number` }
      return { value: p }
    }
    case 'idno':
      return { value: toIdNo(s) }
    default:
      return { value: s }
  }
}
