import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

const MAX_PICKUPS = 3

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const childId = Number(b.childId)
  const child = await prisma.child.findUnique({ where: { id: childId }, include: { pickups: true } })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })

  if (b.remove) {
    const p = await prisma.authorizedPickup.findUnique({ where: { id: Number(b.remove) } })
    if (!p || p.child_id !== childId) throw createError({ statusCode: 404, message: 'That person is not on this child’s list.' })
    await prisma.authorizedPickup.delete({ where: { id: p.id } })
    await record(event, {
      action: 'PICKUP_REMOVED', severity: 'WARNING', entity: 'Child', entityId: childId,
      entityLabel: child.full_name, before: { name: p.name, relationship: p.relationship },
    })
    return { ok: true }
  }

  if (child.pickups.length >= MAX_PICKUPS)
    throw createError({ statusCode: 400, message: `A child may have at most ${MAX_PICKUPS} authorised people besides their guardians. Remove one first.` })
  if (!b.name?.trim() || !b.phone?.trim())
    throw createError({ statusCode: 400, message: 'A name and a phone number are required.' })

  // No card: a pickup person never checks a child out themselves. Staff record who
  // collected the child after the child taps to go home (staff/checkout.post.ts).
  const p = await prisma.authorizedPickup.create({
    data: {
      child_id: childId, name: b.name.trim(), relationship: b.relationship || 'OTHER',
      phone: b.phone.trim(), ic_number: b.ic_number || null,
      priority: child.pickups.length + 1, note: b.note || null,
    },
  })
  await record(event, {
    action: 'PICKUP_ADDED', severity: 'WARNING', entity: 'Child', entityId: childId,
    entityLabel: child.full_name,
    after: { name: p.name, relationship: p.relationship },
  })
  return { ok: true, id: p.id }
})
