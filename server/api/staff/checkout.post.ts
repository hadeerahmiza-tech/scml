import { requireStaff } from '~~/server/utils/auth'
import { handleScan } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, pickedUpBy } = await readBody(event)
  if (!pickedUpBy) throw createError({ statusCode: 400, message: 'Record who is collecting the child.' })
  const res: any = await handleScan({ childId: Number(childId), method: 'MANUAL', userId: actor.id, pickedUpBy })
  const child = await prisma.child.findUnique({ where: { id: Number(childId) } })
  await record(event, {
    action: 'MANUAL_CHECK_OUT', entity: 'Attendance', entityId: res.attendance_id,
    entityLabel: child?.full_name, after: { picked_up_by: pickedUpBy, method: 'MANUAL' },
  })
  return res
})
