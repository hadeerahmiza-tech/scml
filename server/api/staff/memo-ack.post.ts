import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { notify } from '~~/server/services/notify'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertInScope } from '~~/server/utils/centre'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { id, reply, status } = await readBody(event)
  if (status && !['ACKNOWLEDGED', 'DONE'].includes(status))
    throw createError({ statusCode: 400, message: 'A note can only be acknowledged or marked done.' })
  // A note carries no branch of its own; the child it is about does.
  const found = await prisma.parentMemo.findUnique({ where: { id: Number(id) }, include: { child: true } })
  if (!found || found.deleted_at) throw createError({ statusCode: 404, message: 'Note not found.' })
  assertInScope(await resolveScope(event), found.child.centre_id)
  const memo = await prisma.parentMemo.update({
    where: { id: found.id },
    data: { status: status || 'ACKNOWLEDGED', ack_by: actor.id, ack_at: new Date(), staff_reply: reply || undefined },
    include: { child: true },
  })
  await notify([memo.parent_id], {
    title: `${actor.full_name} saw your note about ${memo.child.nickname || memo.child.full_name}`,
    body: reply || 'Acknowledged by the centre.',
    link: '/parent', kind: 'MEMO', entity: 'ParentMemo', entityId: memo.id,
  })
  await record(event, { action: 'PARENT_MEMO_ACKNOWLEDGED', entity: 'ParentMemo', entityId: memo.id, entityLabel: memo.child.full_name })
  return { ok: true }
})
