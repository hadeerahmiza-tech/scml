import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertInScope } from '~~/server/utils/centre'

/** Admin only — edit a guardian's own details, and/or make them the child's primary contact
 *  (clearing is_primary off any other guardian of the same child first — there's exactly one). */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Guardian ID is required.' })

  const guardian = await prisma.childGuardian.findUnique({ where: { id }, include: { child: true } })
  if (!guardian) throw createError({ statusCode: 404, message: 'Guardian not found.' })
  assertInScope(await resolveScope(event), guardian.child.centre_id)
  if (!b.name?.trim()) throw createError({ statusCode: 400, message: 'Name cannot be empty.' })
  if (!b.phone?.trim()) throw createError({ statusCode: 400, message: 'Phone cannot be empty.' })

  const makePrimary = !!b.is_primary

  await prisma.$transaction(async (tx) => {
    if (makePrimary && !guardian.is_primary) {
      await tx.childGuardian.updateMany({ where: { child_id: guardian.child_id }, data: { is_primary: false, is_billing: false } })
    }
    await tx.childGuardian.update({
      where: { id },
      data: {
        name: b.name.trim(), relationship: b.relationship || guardian.relationship,
        phone: b.phone.trim(), email: b.email?.trim() || null,
        // The IC shown to admins is masked, so only overwrite it when a fresh value was typed.
        ic_number: b.ic_number?.trim() ? b.ic_number.trim() : guardian.ic_number,
        ...(makePrimary ? { is_primary: true, is_billing: true } : {}),
      },
    })
  })

  await record(event, {
    action: 'CHILD_GUARDIAN_UPDATED', entity: 'Child', entityId: guardian.child_id,
    entityLabel: b.name.trim(), after: { guardian_id: id, is_primary: makePrimary },
  })

  return { ok: true }
})
