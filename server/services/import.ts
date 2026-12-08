import ExcelJS from 'exceljs'
import { prisma } from '../utils/prisma'
import { ENTITIES, type Col } from './importSpec'
import { coerceCell, clean, CLEAR } from './coerce'
import { EXAMPLE_MARKER } from './xlsx'
import { ensureParentHome } from '../utils/centre'
import { startingPassword } from '../utils/auth'
import { nextStudentId, sameChild } from './studentId'
import { normaliseCardUid } from '../utils/cardUid'
import bcrypt from 'bcryptjs'

/** Starting password for an account created by import — same as every other creation path.
 *  Hashed once per role: the upserts below build it for every row, existing or not. */
const hashes = new Map<string, string>()
function startingHash(role: string) {
  if (!hashes.has(role)) hashes.set(role, bcrypt.hashSync(startingPassword(role), 10))
  return hashes.get(role)!
}

export type RowError = { column: string; message: string }
export type Parsed = {
  row_number: number
  raw: Record<string, any>
  parsed: Record<string, any>
  errors: RowError[]
  verdict: 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'ERROR'
  before?: any
  target_type?: string
  target_id?: number
  changes?: Record<string, [any, any]>
}

const norm = (s: string) => String(s || '').toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '').replace(/^_+|_+$/g, '')

/** Map the sheet's headers onto our field keys, tolerating renames and aliases. */
export function mapHeaders(headers: string[], entity: string) {
  const cols = ENTITIES[entity].columns
  const map: Record<number, Col> = {}
  const unmatched: string[] = []
  headers.forEach((h, i) => {
    const n = norm(String(h).replace(/\*/g, ''))
    if (!n) return
    const col = cols.find(c => norm(c.header) === n)
      || cols.find(c => norm(c.key) === n)
      || cols.find(c => (c.aliases || []).some(a => norm(a) === n))
    if (col) map[i] = col
    else unmatched.push(String(h))
  })
  const mapped = new Set(Object.values(map).map(c => c.key))
  const missingRequired = cols.filter(c => c.required && !mapped.has(c.key)).map(c => c.header)
  return { map, unmatched, missingRequired }
}

export async function readSheet(source: string | Buffer) {
  const wb = new ExcelJS.Workbook()
  if (Buffer.isBuffer(source)) await wb.xlsx.load(source)
  else await wb.xlsx.readFile(source)
  const ws = wb.getWorksheet('Data') || wb.worksheets[0]
  if (!ws) throw createError({ statusCode: 400, message: 'That file has no worksheet we can read.' })
  const rows: { number: number; values: any[] }[] = []
  let headers: string[] = []
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    const vals = (row.values as any[]).slice(1)
    if (n === 1) { headers = vals.map(v => clean(v)); return }
    if (clean(vals[0]) === EXAMPLE_MARKER) return
    if (vals.every(v => clean(v) === '')) return
    rows.push({ number: n, values: vals })
  })
  return { headers, rows }
}

/** Validate every row before anything is written. */
export async function validateRows(entity: string, headers: string[], rows: { number: number; values: any[] }[], centreId: number) {
  const { map } = mapHeaders(headers, entity)
  const out: Parsed[] = []
  const seenKeys = new Map<string, number>()

  const classrooms = await prisma.classroom.findMany()
  const roomByName = new Map(classrooms.map(c => [c.name.toLowerCase(), c]))

  for (const r of rows) {
    const raw: Record<string, any> = {}
    const parsed: Record<string, any> = {}
    const errors: RowError[] = []

    for (const [idxStr, col] of Object.entries(map)) {
      const i = Number(idxStr)
      const cell = r.values[i]
      raw[col.header] = clean(cell)
      const res = coerceCell(col, cell)
      if (res.error) errors.push({ column: col.header, message: res.error })
      else if (res.clear) parsed[col.key] = null
      else if (res.value !== undefined) parsed[col.key] = res.value
    }

    // ---- entity-specific rules ----
    if (entity === 'children') {
      // Saved the way a reader sends it, so the card works the first time it is tapped.
      if (parsed.nfc_uid) {
        const uid = normaliseCardUid(parsed.nfc_uid)
        if (uid) parsed.nfc_uid = uid
        else errors.push({ column: 'nfc_card_uid', message: 'A card UID is made of the digits 0–9 and letters A–F only.' })
      }
      const room = parsed.classroom_name ? roomByName.get(String(parsed.classroom_name).toLowerCase()) : null
      if (parsed.classroom_name && !room) {
        const near = suggest(String(parsed.classroom_name), classrooms.map(c => c.name))
        errors.push({
          column: 'classroom_name',
          message: `"${parsed.classroom_name}" does not exist.` + (near ? ` Did you mean "${near}"?` : ' Import classrooms first.'),
        })
      }
      if (room) {
        if (parsed.program && parsed.program !== room.program)
          errors.push({ column: 'program_code', message: `${parsed.program} does not match classroom ${room.name} (${room.program}). Leave it blank to use the classroom's program.` })
        parsed.program = room.program
        parsed.classroom_id = room.id
      }
      if (parsed.dob && parsed.dob > new Date())
        errors.push({ column: 'date_of_birth', message: 'Date of birth cannot be in the future' })
      if (parsed.dob && parsed.enrolled_on && parsed.enrolled_on < parsed.dob)
        errors.push({ column: 'enrolment_date', message: 'Enrolment date is before the date of birth' })
      if (parsed.program === 'TRANSIT' && !parsed.school_name)
        errors.push({ column: 'school_name', message: 'Required for TRANSIT children' })
    }
    if (entity === 'classrooms' && parsed.capacity != null && (parsed.capacity < 1 || parsed.capacity > 60))
      errors.push({ column: 'capacity', message: 'Capacity must be between 1 and 60' })

    // ---- duplicates inside the file itself ----
    // A child is known by their student ID, or — new to us, so without one yet — by full
    // name and date of birth.
    const childKey = entity === 'children' && !parsed.student_id && parsed.full_name && parsed.dob
      ? `${String(parsed.full_name).trim().toLowerCase()}|${new Date(parsed.dob).toISOString().slice(0, 10)}` : ''
    const keyField = entity === 'children' ? (parsed.student_id ? 'student_id' : 'full_name') : entity === 'staff' ? 'email' : 'name'
    const key = childKey || (parsed[keyField] ? String(parsed[keyField]).toLowerCase() : '')
    if (key) {
      if (seenKeys.has(key))
        errors.push({ column: keyField, message: `Duplicate of row ${seenKeys.get(key)} in this same file` })
      else seenKeys.set(key, r.number)
    }

    const p: Parsed = { row_number: r.number, raw, parsed, errors, verdict: errors.length ? 'ERROR' : 'CREATE' }

    // ---- create vs update vs unchanged ----
    if (!errors.length && key) {
      const existing = await findExisting(entity, parsed, centreId)
      if (!existing && entity === 'children') {
        if (parsed.student_id)
          errors.push({ column: 'student_id', message: `No child with student ID ${parsed.student_id} at this branch. Leave it blank for a new child.` })
        else {
          // Already on file at another branch: they join this one by a transfer request,
          // which keeps their record, rather than as a second child.
          const elsewhere = (await sameChild(parsed.full_name, new Date(parsed.dob))).find((c) => c.centre_id !== centreId)
          if (elsewhere)
            errors.push({ column: 'full_name', message: `Same name and date of birth as student ID ${elsewhere.student_id} at ${elsewhere.centre.name}. Request a transfer with that ID, or add this child by hand if they are someone else.` })
        }
        if (errors.length) p.verdict = 'ERROR'
      }
      if (existing) {
        const changes: Record<string, [any, any]> = {}
        for (const [k, v] of Object.entries(parsed)) {
          // Only compare fields that actually live on this record. Guardian and
          // emergency columns are written to other tables, so they would otherwise
          // make every re-import look like a change.
          if (!(k in (existing as any))) continue
          const cur = (existing as any)[k]
          if (!same(cur, v)) changes[k] = [cur, v]
        }
        p.before = existing
        p.target_type = entity === 'children' ? 'Child' : entity === 'staff' ? 'User' : 'Classroom'
        p.target_id = existing.id
        p.changes = changes
        p.verdict = Object.keys(changes).length ? 'UPDATE' : 'UNCHANGED'
      }
    }
    out.push(p)
  }
  return out
}

function same(a: any, b: any) {
  if (a instanceof Date && b instanceof Date) return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10)
  if (a instanceof Date) return a.toISOString().slice(0, 10) === String(b).slice(0, 10)
  if (a == null && b == null) return true
  return String(a ?? '') === String(b ?? '')
}

function suggest(input: string, options: string[]) {
  const a = input.toLowerCase().replace(/[^a-z0-9]/g, '')
  let best: string | null = null, bestScore = 0
  for (const o of options) {
    const b = o.toLowerCase().replace(/[^a-z0-9]/g, '')
    let hits = 0
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) hits++
    const score = hits / Math.max(a.length, b.length)
    if (score > bestScore) { bestScore = score; best = o }
  }
  return bestScore > 0.6 ? best : null
}

async function findExisting(entity: string, parsed: any, centreId: number) {
  // A student ID and an email are unique across the group; a classroom name only within a
  // branch. A child given without an ID is matched on full name and date of birth here.
  if (entity === 'children') {
    if (parsed.student_id) return prisma.child.findUnique({ where: { student_id: String(parsed.student_id).trim() } })
    return prisma.child.findFirst({
      where: { centre_id: centreId, full_name: { equals: String(parsed.full_name).trim(), mode: 'insensitive' }, dob: parsed.dob },
    })
  }
  if (entity === 'staff') return prisma.user.findUnique({ where: { email: parsed.email } })
  return prisma.classroom.findFirst({ where: { name: parsed.name, centre_id: centreId } })
}

/** Commit the batch. Upserts only — nothing is ever deleted. */
export async function commitRows(entity: string, batchId: number, rows: Parsed[], mode: string, centreId: number) {
  const usable = rows.filter(r => r.verdict === 'CREATE' || r.verdict === 'UPDATE')
  if (mode === 'ALL_OR_NOTHING' && rows.some(r => r.verdict === 'ERROR'))
    throw createError({ statusCode: 400, message: 'The file has errors and "all or nothing" was chosen. Nothing was imported.' })

  let created = 0, updated = 0
  for (const r of usable) {
    const p = r.parsed
    if (entity === 'classrooms') {
      const data: any = { name: p.name, program: p.program, capacity: p.capacity, notes: p.notes ?? undefined, import_batch_id: batchId }
      // Not an upsert: the name is unique per branch, so there is no single unique key
      // to upsert on.
      const found = await prisma.classroom.findFirst({ where: { name: p.name, centre_id: centreId } })
      const rec = found
        ? await prisma.classroom.update({ where: { id: found.id }, data: strip(data) })
        : await prisma.classroom.create({ data: { ...data, centre_id: centreId } })
      r.target_type = 'Classroom'; r.target_id = rec.id
    } else if (entity === 'staff') {
      const data: any = {
        email: p.email, full_name: p.full_name, phone: p.phone, role: p.role,
        start_date: p.start_date ?? undefined,
        status: p.status || 'ACTIVE', must_change_pw: true, import_batch_id: batchId,
      }
      // Only a brand-new account needs a starting password — never touch an existing one's password on re-import.
      const rec = await prisma.user.upsert({
        where: { email: p.email }, update: strip(data),
        create: { ...data, password_hash: startingHash(p.role) },
      })
      r.target_type = 'User'; r.target_id = rec.id
      if (p.assigned_classrooms) {
        for (const nm of String(p.assigned_classrooms).split(';').map((s: string) => s.trim()).filter(Boolean)) {
          const room = await prisma.classroom.findFirst({ where: { name: nm, centre_id: centreId } })
          if (room) await prisma.classTeacher.upsert({
            where: { classroom_id_user_id: { classroom_id: room.id, user_id: rec.id } },
            update: {}, create: { classroom_id: room.id, user_id: rec.id },
          })
        }
      }
    } else {
      const data: any = {
        full_name: p.full_name, nickname: p.nickname ?? undefined,
        dob: p.dob, gender: p.gender, program: p.program, classroom_id: p.classroom_id ?? undefined,
        enrolled_on: p.enrolled_on, status: p.status || 'ACTIVE', nfc_uid: p.nfc_uid || undefined,
        photo_consent: p.photo_consent ?? false, allergies: p.allergies ?? undefined,
        medical_notes: p.medical_notes ?? undefined, dietary_notes: p.dietary_notes ?? undefined,
        blood_type: p.blood_type ?? undefined, school_name: p.school_name ?? undefined,
        school_session: p.school_session ?? undefined, transport_mode: p.transport_mode ?? undefined,
        import_batch_id: batchId,
      }
      // Matched when the file was checked; a new child gets their student ID now.
      const rec = r.target_id
        ? await prisma.child.update({ where: { id: r.target_id }, data: strip(data) })
        : await prisma.child.create({ data: { ...data, centre_id: centreId, student_id: await nextStudentId() } })
      r.target_type = 'Child'; r.target_id = rec.id
      await upsertGuardians(rec.id, rec.centre_id, p)
    }
    if (r.verdict === 'CREATE') created++; else updated++
  }
  return { created, updated }
}

const strip = (o: any) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

/** A guardian is matched by email, else phone — so siblings share one parent account. */
async function upsertGuardians(childId: number, centreId: number, p: any) {
  for (const n of [1, 2]) {
    const name = p[`guardian${n}_name`]
    if (!name) continue
    const email = p[`guardian${n}_email`] || null
    const phone = p[`guardian${n}_phone`] || ''
    let userId: number | null = null
    if (email) {
      const u = await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          email, full_name: name, role: 'PARENT', status: 'ACTIVE', phone, must_change_pw: true,
          password_hash: startingHash('PARENT'),
        },
      })
      userId = u.id
      await ensureParentHome(u.id, centreId)
    }
    const existing = await prisma.childGuardian.findFirst({
      where: { child_id: childId, OR: [email ? { email } : undefined, phone ? { phone } : undefined].filter(Boolean) as any },
    })
    const data = {
      child_id: childId, user_id: userId, name, relationship: p[`guardian${n}_relationship`] || 'GUARDIAN',
      phone, email,
      is_primary: p[`guardian${n}_is_primary`] ?? n === 1,
      is_billing: p[`guardian${n}_is_billing`] ?? n === 1,
    }
    if (existing) await prisma.childGuardian.update({ where: { id: existing.id }, data })
    else await prisma.childGuardian.create({ data })
  }
  if (p.emergency_name && p.emergency_phone) {
    const ex = await prisma.childGuardian.findFirst({ where: { child_id: childId, is_emergency: true, phone: p.emergency_phone } })
    if (!ex) await prisma.childGuardian.create({
      data: {
        child_id: childId, name: p.emergency_name, phone: p.emergency_phone,
        relationship: p.emergency_relationship || 'OTHER', is_emergency: true,
      },
    })
  }
}
