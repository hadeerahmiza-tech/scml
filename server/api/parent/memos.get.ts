import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  return prisma.parentMemo.findMany({
    where: { child_id: { in: kids.map((c) => c!.id) }, deleted_at: null },
    orderBy: { id: 'desc' }, take: 50,
    include: { child: true },
  })
})
