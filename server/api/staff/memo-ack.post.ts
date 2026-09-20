import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { notify } from '~~/server/services/notify'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { id, reply, status } = await readBody(event)
  const memo = await prisma.parentMemo.update({
    where: { id: Number(id) },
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
