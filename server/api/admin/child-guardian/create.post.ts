import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { ensureParentHome } from '~~/server/utils/centre'

/** Admin only — add a new guardian (e.g. the missing Mother or Father) to a child that's
 *  already registered. Optionally creates that parent's login, same as at child creation. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const childId = Number(b.childId)
  if (!childId) throw createError({ statusCode: 400, message: 'Child ID is required.' })
  if (!b.name?.trim()) throw createError({ statusCode: 400, message: 'Name is required.' })
  if (!b.phone?.trim()) throw createError({ statusCode: 400, message: 'Phone is required.' })

  const child = await prisma.child.findUnique({ where: { id: childId } })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })

  let userId: number | null = null
  if (b.email?.trim()) {
    const email = String(b.email).trim().toLowerCase()
    const u = await prisma.user.upsert({
      where: { email }, update: {},
      create: {
        email, full_name: b.name.trim(), role: 'PARENT', status: 'ACTIVE', phone: b.phone.trim(),
        // No password until an admin issues a one-off one (People → Fix now).
        password_hash: null, must_change_pw: true,
      },
    })
    userId = u.id
    await ensureParentHome(u.id, child.centre_id)
  }

  const makePrimary = !!b.is_primary
  const guardian = await prisma.$transaction(async (tx) => {
    if (makePrimary) await tx.childGuardian.updateMany({ where: { child_id: childId }, data: { is_primary: false, is_billing: false } })
    return tx.childGuardian.create({
      data: {
        child_id: childId, user_id: userId, name: b.name.trim(),
        relationship: b.relationship || 'GUARDIAN', phone: b.phone.trim(),
        email: b.email?.trim().toLowerCase() || null, ic_number: b.ic_number?.trim() || null,
        is_primary: makePrimary, is_billing: makePrimary,
      },
    })
  })

  await record(event, {
    action: 'CHILD_GUARDIAN_ADDED', entity: 'Child', entityId: childId,
    entityLabel: child.full_name, after: { guardian_id: guardian.id, name: guardian.name, relationship: guardian.relationship },
  })

  return { ok: true, id: guardian.id }
})
