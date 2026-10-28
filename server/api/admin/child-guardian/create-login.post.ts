import bcrypt from 'bcryptjs'
import { requireAdmin, startingPassword } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, assertInScope, ensureParentHome } from '~~/server/utils/centre'
import { record } from '~~/server/utils/audit'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Admin only — give an existing guardian contact a parent login, so they can sign in and see
 *  their child. If another child's guardian already uses that email, they are linked to that
 *  same account rather than getting a second one (siblings share one parent login). */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Guardian ID is required.' })

  const guardian = await prisma.childGuardian.findUnique({ where: { id }, include: { child: true } })
  if (!guardian) throw createError({ statusCode: 404, message: 'That contact was not found.' })
  // ChildGuardian carries no branch; the child it belongs to does.
  assertInScope(await resolveScope(event), guardian.child.centre_id)
  if (guardian.user_id) throw createError({ statusCode: 400, message: `${guardian.name} already has a login.` })

  const email = String(b.email || guardian.email || '').trim().toLowerCase()
  if (!EMAIL_RE.test(email))
    throw createError({ statusCode: 400, message: `Give ${guardian.name} an email address — that is their sign-in name.` })

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing && existing.role !== 'PARENT')
    throw createError({ statusCode: 409, message: `${email} belongs to a staff account. Use a different email.` })

  const starting = existing ? null : startingPassword('PARENT')
  const user = existing ?? await prisma.user.create({
    data: {
      email, full_name: guardian.name, role: 'PARENT', status: 'ACTIVE', phone: guardian.phone,
      password_hash: bcrypt.hashSync(starting!, 10), must_change_pw: true,
    },
  })
  await prisma.childGuardian.update({ where: { id }, data: { user_id: user.id, email } })
  await ensureParentHome(user.id, guardian.child.centre_id)

  await record(event, {
    action: existing ? 'CHILD_GUARDIAN_LINKED' : 'PARENT_LOGIN_CREATED', entity: 'Child',
    entityId: guardian.child_id, entityLabel: guardian.child.full_name,
    after: { guardian: guardian.name, parent_id: user.id, email, reused_existing: !!existing },
  })

  return { ok: true, linked: !!existing, email, starting_password: starting }
})
