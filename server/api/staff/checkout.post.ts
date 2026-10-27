import { requireStaff } from '~~/server/utils/auth'
import { handleScan, today } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
import { prisma } from '~~/server/utils/prisma'

const same = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Staff record who collected a child — after the child taps their card to go home, or
 * straight from the kiosk. The only way a child is checked out.
 *
 * The kiosk offers the people allowed to collect, but that list is only a screen; the
 * refusal lives here. A guardian marked "not allowed to collect" is turned away however
 * the name arrives, including typed into "Other".
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, pickedUpBy } = await readBody(event)
  const who = String(pickedUpBy || '').trim()
  if (!who) throw createError({ statusCode: 400, message: 'Record who is collecting the child.' })

  // Scoped: a child at another branch is not found.
  const child = await prisma.child.findUnique({
    where: { id: Number(childId) },
    include: { guardians: true, pickups: true },
  })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })

  const att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date: today() } } })
  if (!att?.check_in_at || att.check_out_at)
    throw createError({ statusCode: 400, message: `${child.nickname || child.full_name} is not checked in.` })

  const barred = child.guardians.find((g) => !g.can_pickup && same(g.name, who))
    ?? child.pickups.find((p) => !p.is_active && same(p.name, who))
  if (barred)
    throw createError({ statusCode: 403, message: `${barred.name} is not allowed to collect ${child.nickname || child.full_name}.` })

  const listed = child.guardians.some((g) => g.can_pickup && same(g.name, who))
    || child.pickups.some((p) => p.is_active && same(p.name, who))

  const res: any = await handleScan({ childId: child.id, method: 'MANUAL', userId: actor.id, pickedUpBy: who })
  await record(event, {
    action: 'MANUAL_CHECK_OUT', entity: 'Attendance', entityId: res.attendance_id,
    entityLabel: child.full_name, centreId: child.centre_id,
    after: { picked_up_by: who, on_pickup_list: listed, after_tap: !!att.pickup_requested_at },
  })
  return res
})
