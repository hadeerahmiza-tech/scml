import ExcelJS from 'exceljs'
import { requireAdmin, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope } from '~~/server/utils/centre'
import { record, maskId, auditWhere } from '~~/server/utils/audit'
import { buildRoundTrip } from '~~/server/services/xlsx'
import { getSetting } from '~~/server/utils/settings'

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)   // exports carry family contact details, so admin only
  const centreName = await getSetting<string>('group_name')
  const FOOTER = `Confidential — ${centreName}. Contains personal data of children. Handle under PDPA 2010.`
  const q = getQuery(event)
  const report = String(q.report || 'children')
  const unmasked = q.unmasked === 'true'
  const reason = String(q.reason || '')
  const roundTrip = q.format === 'import'

  if (unmasked) {
    if (reason.trim().length < 5)
      throw createError({ statusCode: 400, message: 'Give a reason for exporting full ID numbers.' })
  }

  let rows: any[] = []
  let title = ''

  if (report === 'children') {
    title = 'Children'
    const children = await prisma.child.findMany({
      where: { deleted_at: null }, orderBy: { full_name: 'asc' },
      include: { classroom: true, guardians: true },
    })
    if (roundTrip) {
      const wb = await buildRoundTrip('children', children.map((c) => {
        const g1 = c.guardians.find(g => g.is_primary && !g.is_emergency) || c.guardians.find(g => !g.is_emergency)
        const g2 = c.guardians.filter(g => !g.is_emergency && g.id !== g1?.id)[0]
        const em = c.guardians.find(g => g.is_emergency)
        return {
          full_name: c.full_name, nickname: c.nickname, mykid_no: unmasked ? c.mykid_no : maskId(c.mykid_no),
          dob: fmt(c.dob), gender: c.gender, classroom_name: c.classroom?.name, program: c.program,
          enrolled_on: fmt(c.enrolled_on), status: c.status, nfc_uid: c.nfc_uid,
          photo_consent: c.photo_consent ? 'YES' : 'NO', allergies: c.allergies,
          medical_notes: c.medical_notes, dietary_notes: c.dietary_notes, blood_type: c.blood_type,
          guardian1_name: g1?.name, guardian1_relationship: g1?.relationship, guardian1_ic: g1?.ic_number,
          guardian1_phone: g1?.phone, guardian1_email: g1?.email,
          guardian1_is_primary: g1?.is_primary ? 'YES' : 'NO', guardian1_is_billing: g1?.is_billing ? 'YES' : 'NO',
          guardian2_name: g2?.name, guardian2_relationship: g2?.relationship, guardian2_ic: g2?.ic_number,
          guardian2_phone: g2?.phone, guardian2_email: g2?.email,
          emergency_name: em?.name, emergency_phone: em?.phone, emergency_relationship: em?.relationship,
          school_name: c.school_name, school_session: c.school_session, transport_mode: c.transport_mode,
        }
      }))
      return send(event, wb, `sicomel-children-import-format.xlsx`, { event, report, unmasked, reason, count: children.length })
    }
    rows = children.map(c => ({
      Name: c.full_name, Nickname: c.nickname, MyKid: unmasked ? c.mykid_no : maskId(c.mykid_no),
      'Date of birth': fmt(c.dob), Gender: c.gender, Classroom: c.classroom?.name, Program: c.program,
      Status: c.status, Allergies: c.allergies, 'Photo consent': c.photo_consent ? 'YES' : 'NO',
      'NFC card': c.nfc_uid, Guardian: c.guardians[0]?.name, 'Guardian phone': c.guardians[0]?.phone,
    }))
  } else if (report === 'attendance') {
    title = 'Attendance register'
    const atts = await prisma.attendance.findMany({
      orderBy: [{ date: 'desc' }], include: { child: { include: { classroom: true } }, temperatures: true },
      take: 5000,
    })
    const staff = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'TEACHER'] } } })
    const byId = new Map(staff.map(s => [s.id, s.full_name]))
    rows = atts.map(a => ({
      Date: fmt(a.date), Child: a.child.full_name, Classroom: a.child.classroom?.name,
      'Check in': time(a.check_in_at), 'Check in method': a.check_in_method || '',
      'Check out': time(a.check_out_at), 'Check out method': a.check_out_method || '',
      'Recorded by': a.check_in_by ? byId.get(a.check_in_by) || '' : a.check_in_device ? 'Device' : '',
      Temperature: a.temperatures[0] ? Number(a.temperatures[0].celsius) : '',
      Fever: a.temperatures.some(t => t.is_fever) ? 'YES' : '',
      'Picked up by': a.picked_up_by || '', Absent: a.absent_reason || '', Edited: a.edited ? 'YES' : '',
    }))
  } else if (report === 'staff') {
    title = 'Staff'
    // Staff are group-level, so the branch filter is explicit: an admin exports the
    // people at their own branches, and only those branches' classroom names.
    const scope = await resolveScope(event)
    const users = await prisma.user.findMany({
      where: {
        role: { in: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] }, deleted_at: null,
        ...(scope.kind === 'all' ? {} : { centres: { some: { centre_id: { in: scope.ids } } } }),
      },
      include: {
        teaching: {
          include: { classroom: true },
          ...(scope.kind === 'all' ? {} : { where: { classroom: { centre_id: { in: scope.ids } } } }),
        },
      },
    })
    rows = users.map(u => ({
      Name: u.full_name, Email: u.email, Phone: u.phone, Role: u.role, Status: u.status,
      IC: unmasked ? u.ic_number : maskId(u.ic_number),
      Classrooms: u.teaching.map(t => t.classroom.name).join('; '),
      'Last login': u.last_login_at ? fmt(u.last_login_at) : '',
    }))
  } else if (report === 'classrooms') {
    title = 'Classrooms'
    const rooms = await prisma.classroom.findMany({ include: { _count: { select: { children: true } }, teachers: { include: { user: true } } } })
    rows = rooms.map(r => ({
      Classroom: r.name, Program: r.program, Capacity: r.capacity, Enrolled: r._count.children,
      Teachers: r.teachers.map(t => t.user.full_name).join('; '), Notes: r.notes,
    }))
  } else if (report === 'audit') {
    if (!isAdmin(actor)) throw createError({ statusCode: 403, message: 'Only an admin can export the audit log.' })
    title = 'Audit log'
    const logs = await prisma.auditLog.findMany({
      where: await auditWhere(await resolveScope(event)), orderBy: { id: 'desc' }, take: 5000,
    })
    rows = logs.map(l => ({
      When: l.created_at.toISOString().replace('T', ' ').slice(0, 19),
      Who: l.actor_name, Role: l.actor_role, Action: l.action, Severity: l.severity,
      Record: `${l.entity}${l.entity_label ? ': ' + l.entity_label : ''}`,
      Reason: l.reason || '', IP: l.ip || '',
    }))
  } else {
    throw createError({ statusCode: 400, message: `Unknown report "${report}".` })
  }

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(title.slice(0, 30))
  ws.addRow([centreName]).font = { bold: true, size: 14 }
  ws.addRow([title]).font = { bold: true, size: 12 }
  ws.addRow([`Generated ${new Date().toLocaleString('en-GB')} by ${actor.full_name}`]).font = { color: { argb: 'FF6B7480' } }
  ws.addRow([unmasked ? `FULL ID NUMBERS INCLUDED — reason: ${reason}` : 'ID numbers are masked'])
    .font = { color: { argb: unmasked ? 'FFB8321F' : 'FF6B7480' }, bold: unmasked }
  ws.addRow([])
  const headerRow = ws.addRow(Object.keys(rows[0] || { Note: 'No rows' }))
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB84A0F' } } })
  rows.forEach(r => ws.addRow(Object.values(r).map(sanitise)))
  ws.columns.forEach(c => { c.width = 20 })
  ws.addRow([]); ws.addRow([FOOTER]).font = { italic: true, color: { argb: 'FF6B7480' } }

  return send(event, wb, `sicomel-${report}-${new Date().toISOString().slice(0, 10)}.xlsx`,
    { event, report, unmasked, reason, count: rows.length })
})

/** Stop a cell that starts with = + - @ from running as a formula in Excel. */
const sanitise = (v: any) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v ?? '')
const fmt = (d: Date) => d.toISOString().slice(0, 10).split('-').reverse().join('/')
const time = (d: Date | null) => (d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }) : '')

async function send(event: any, wb: ExcelJS.Workbook, filename: string, meta: any) {
  await record(meta.event, {
    action: meta.unmasked ? 'EXPORT_UNMASKED' : 'EXPORT_GENERATED',
    severity: meta.unmasked ? 'WARNING' : 'NOTICE',
    entity: 'Export', entityLabel: meta.report,
    after: { report: meta.report, rows: meta.count, unmasked: meta.unmasked },
    reason: meta.reason || null,
  })
  setHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
  return Buffer.from(await wb.xlsx.writeBuffer())
}
