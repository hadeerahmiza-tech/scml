import ExcelJS from 'exceljs'
import { ENTITIES, GROUP_COLOURS, type Col } from './importSpec'
import { prisma } from '../utils/prisma'
import { getSetting } from '../utils/settings'

export const EXAMPLE_MARKER = 'EXAMPLE — delete this row'

/** Build the .xlsx template for an entity, with live reference data from this centre. */
export async function buildTemplate(entity: string) {
  const spec = ENTITIES[entity]
  if (!spec) throw createError({ statusCode: 400, message: `Unknown import type "${entity}".` })

  const centreName = await getSetting<string>('centre_name')
  const wb = new ExcelJS.Workbook()
  wb.creator = centreName
  wb.created = new Date()

  // ---------- Sheet 1: Data ----------
  const ws = wb.addWorksheet('Data', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = spec.columns.map((c) => ({
    header: c.header + (c.required ? ' *' : ''),
    key: c.key,
    width: c.width || 18,
  }))

  const head = ws.getRow(1)
  head.height = 24
  spec.columns.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP_COLOURS[c.group || ''] || 'FFB84A0F' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    if (c.hint) cell.note = c.hint
  })

  // Example row, skipped by the parser
  const ex = ws.addRow(Object.fromEntries(spec.columns.map((c, i) => [c.key, i === 0 ? EXAMPLE_MARKER : c.example])))
  ex.font = { italic: true, color: { argb: 'FF9AA3AD' } }

  // Text format on anything Excel would otherwise mangle (leading zeros, long digits)
  spec.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1)
    if (c.type === 'idno' || c.type === 'phone' || c.type === 'text') col.numFmt = '@'
    if (c.type === 'date') col.numFmt = 'dd/mm/yyyy'
  })

  // ---------- Sheet 3 first: Reference (dropdowns point at it) ----------
  const ref = wb.addWorksheet('Reference')
  ref.getCell('A1').value = 'Valid values — do not edit this sheet'
  ref.getCell('A1').font = { bold: true, size: 12 }

  const classrooms = await prisma.classroom.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } })
  let col = 1
  const listRanges: Record<string, string> = {}

  function addList(title: string, values: string[]) {
    const letter = ref.getColumn(col).letter
    ref.getCell(`${letter}3`).value = title
    ref.getCell(`${letter}3`).font = { bold: true }
    values.forEach((v, i) => { ref.getCell(`${letter}${4 + i}`).value = v })
    ref.getColumn(col).width = Math.max(16, title.length + 2)
    listRanges[title] = `Reference!$${letter}$4:$${letter}$${3 + Math.max(values.length, 1)}`
    col++
  }

  const enumCols = spec.columns.filter((c) => c.type === 'enum' || c.type === 'yesno')
  const seen = new Set<string>()
  for (const c of enumCols) {
    const title = c.header
    if (seen.has(title)) continue
    seen.add(title)
    addList(title, c.type === 'yesno' ? ['YES', 'NO'] : c.options || [])
  }
  if (spec.columns.some((c) => c.key === 'classroom_name' || c.key === 'lead_teacher_email' || c.key === 'assigned_classrooms')) {
    addList('classroom_name', classrooms.map((c) => c.name))
  }
  // A human-readable crib of classroom -> program
  const cl = ref.getColumn(col).letter
  ref.getCell(`${cl}3`).value = 'classroom → program'
  ref.getCell(`${cl}3`).font = { bold: true }
  classrooms.forEach((c, i) => { ref.getCell(`${cl}${4 + i}`).value = `${c.name} → ${c.program}` })
  ref.getColumn(col).width = 32

  // Attach the dropdowns now that the ranges exist
  spec.columns.forEach((c, i) => {
    const range = listRanges[c.header]
    if (!range) return
    for (let r = 2; r <= 500; r++) {
      ws.getCell(r, i + 1).dataValidation = {
        type: 'list', allowBlank: !c.required, formulae: [range],
        showErrorMessage: true, errorTitle: 'Not a valid value',
        error: `Pick one of the values from the Reference sheet.`,
      }
    }
  })

  // ---------- Sheet 2: Instructions ----------
  const ins = wb.addWorksheet('Instructions')
  ins.getColumn(1).width = 4
  ins.getColumn(2).width = 30
  ins.getColumn(3).width = 90
  let r = 1
  const line = (a: string, b = '', bold = false, size = 11) => {
    ins.getCell(r, 2).value = a
    ins.getCell(r, 3).value = b
    ins.getCell(r, 2).font = { bold: bold || !!a, size }
    ins.getCell(r, 3).alignment = { wrapText: true, vertical: 'top' }
    r++
  }
  line(`${centreName} — ${spec.label} import`, '', true, 14); r++
  spec.intro.forEach((t) => { line('', t); })
  r++
  line('IMPORTANT', 'Keep ID and phone columns formatted as Text. If Excel turns 230814-14-0234 into a number or strips a leading zero, the row will fail.')
  line('', 'Do not rename, reorder or delete the header row. You may delete the grey example row.')
  line('', 'Maximum 2,000 rows and 5 MB per file.')
  r++
  line('Columns', '', true, 12)
  spec.columns.forEach((c) => {
    ins.getCell(r, 2).value = c.header + (c.required ? ' *' : '')
    ins.getCell(r, 2).font = { bold: !!c.required }
    const bits = [c.required ? 'Required' : 'Optional', typeLabel(c)]
    if (c.hint) bits.push(c.hint)
    if (c.example) bits.push(`e.g. ${c.example}`)
    ins.getCell(r, 3).value = bits.join(' · ')
    ins.getCell(r, 3).alignment = { wrapText: true, vertical: 'top' }
    r++
  })

  wb.worksheets.forEach((s) => { if (s.name !== 'Data') s.state = 'visible' })
  return { wb, filename: `${spec.file}.xlsx` }
}

function typeLabel(c: Col) {
  switch (c.type) {
    case 'date': return 'Date DD/MM/YYYY'
    case 'int': return 'Whole number'
    case 'enum': return `One of: ${(c.options || []).join(', ')}`
    case 'yesno': return 'YES or NO'
    case 'email': return 'Email address'
    case 'phone': return 'Phone number'
    case 'idno': return 'ID number (text)'
    default: return 'Text'
  }
}

/** Export rows using the exact import headers, so the file can be edited and re-imported. */
export async function buildRoundTrip(entity: string, rows: Record<string, any>[]) {
  const spec = ENTITIES[entity]
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Data', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = spec.columns.map((c) => ({ header: c.header + (c.required ? ' *' : ''), key: c.key, width: c.width || 18 }))
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB84A0F' } }
  })
  rows.forEach((row) => ws.addRow(row))
  spec.columns.forEach((c, i) => {
    if (c.type === 'idno' || c.type === 'phone') ws.getColumn(i + 1).numFmt = '@'
  })
  return wb
}
