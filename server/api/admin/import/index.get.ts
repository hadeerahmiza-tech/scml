import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const batches = await prisma.importBatch.findMany({ orderBy: { id: 'desc' }, take: 50 })
  const UNDO_MS = 24 * 60 * 60 * 1000
  return batches.map(b => ({
    ...b,
    can_undo: b.status === 'COMPLETED' && !b.undone_at && !!b.committed_at && Date.now() - +b.committed_at < UNDO_MS,
  }))
})
