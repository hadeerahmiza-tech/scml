import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const memo = await prisma.parentMemo.findUnique({ where: { id: Number(id) } })
  if (!memo) throw createError({ statusCode: 404, message: 'Note not found.' })
  await prisma.parentMemo.update({ where: { id: Number(id) }, data: { deleted_at: new Date() } })
  await record(event, { action: 'PARENT_MEMO_DELETED', severity: 'NOTICE', entity: 'ParentMemo', entityId: Number(id) })
  return { ok: true }
})
