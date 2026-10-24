import { rawPrisma } from '~~/server/utils/prisma.unscoped'

export default defineEventHandler(async () => {
  return rawPrisma.centre.findMany({
    where: { is_active: true },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
})
