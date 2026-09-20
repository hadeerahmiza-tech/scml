import { requireParent, assertMyChild } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { notify, staffForChild } from '~~/server/services/notify'
import { record } from '~~/server/utils/audit'

const LABEL: Record<string, string> = {
  GENERAL: 'Note', EARLY_PICKUP: 'Early pick-up', LATE_DROPOFF: 'Late drop-off',
  CLOTHING: 'Clothing', MEDICATION: 'Medication', DIET: 'Food', ABSENCE: 'Absence',
}

/** A drop-off note from a parent. Teachers of that class and all admins are notified. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const b = await readBody(event)
  const childId = Number(b.childId)
  await assertMyChild(actor.id, childId)
  if (!b.body?.trim()) throw createError({ statusCode: 400, message: 'Write the note before sending.' })

  const forDate = b.forDate ? new Date(b.forDate) : new Date()
  const memo = await prisma.parentMemo.create({
    data: {
      child_id: childId, parent_id: actor.id,
      type: b.type || 'GENERAL', body: b.body.trim(),
      for_date: new Date(Date.UTC(forDate.getFullYear(), forDate.getMonth(), forDate.getDate())),
      pickup_time: b.pickupTime || null, pickup_by: b.pickupBy || null,
    },
    include: { child: true },
  })

  const { userIds } = await staffForChild(childId)
  const extra = memo.pickup_time ? ` at ${memo.pickup_time}` : ''
  await notify(userIds, {
    title: `${LABEL[memo.type]} — ${memo.child.nickname || memo.child.full_name}${extra}`,
    body: memo.body.slice(0, 160),
    link: '/staff/memos',
    kind: memo.type === 'EARLY_PICKUP' ? 'URGENT' : 'MEMO',
    entity: 'ParentMemo', entityId: memo.id,
  })
  await record(event, {
    action: 'PARENT_MEMO_SENT', entity: 'ParentMemo', entityId: memo.id,
    entityLabel: memo.child.full_name, after: { type: memo.type, for_date: memo.for_date },
  })
  return { ok: true, id: memo.id, notified: userIds.length }
})
