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

  if (b.nfc_uid) {
    const uid = String(b.nfc_uid).toUpperCase()
    const clashChild = await prisma.child.findUnique({ where: { nfc_uid: uid } })
    const clashPickup = await prisma.authorizedPickup.findUnique({ where: { nfc_uid: uid } })
    const clashGuardian = await prisma.childGuardian.findUnique({ where: { nfc_uid: uid } })
    if (clashChild || clashPickup || clashGuardian)
      throw createError({ statusCode: 409, message: 'That card is already assigned to someone else.' })
  }

  const p = await prisma.authorizedPickup.create({
    data: {
      child_id: childId, name: b.name.trim(), relationship: b.relationship || 'OTHER',
      phone: b.phone.trim(), ic_number: b.ic_number || null,
      nfc_uid: b.nfc_uid ? String(b.nfc_uid).toUpperCase() : null,
      priority: child.pickups.length + 1, note: b.note || null,
    },
  })
  await record(event, {
    action: 'PICKUP_ADDED', severity: 'WARNING', entity: 'Child', entityId: childId,
    entityLabel: child.full_name,
    after: { name: p.name, relationship: p.relationship, has_card: !!p.nfc_uid },
  })
  return { ok: true, id: p.id }
})
