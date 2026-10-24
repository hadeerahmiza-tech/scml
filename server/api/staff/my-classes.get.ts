import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const rows = await prisma.classTeacher.findMany({
    where: { user_id: actor.id },
    include: { classroom: true },
  })
  return rows.map(r => r.classroom_id)
})
