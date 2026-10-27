import { requireAdmin, isSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Never demotable, however the screen is driven. */
const PERMANENT_SUPER_ADMIN = 'hadeerahmiza@gmail.com'

/**
 * Correct a person's own details — the fix for someone being registered wrongly.
 *
 * Until now the only user-editing endpoint was staff-hr.put.ts, which covers employment
 * fields only, so a mistyped name, email or IC could not be put right at all: the choice
 * was deactivating the record (which then blocks re-using the same MyKid or email) or
 * living with it.
 *
 * Email is their sign-in name, so changing it changes how they log in — audited at
 * WARNING. Role moves only between TEACHER and ADMIN; becoming a super admin is a
 * separate, super-admin-only act, and PARENT is not a role you can be given, because
 * being a parent here means being a guardian of a child.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })

  const scope = await resolveScope(event)
  await assertManageableUser(scope, actor, id)

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'A name is required.' })

  const email = String(b.email || '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) throw createError({ statusCode: 400, message: 'Enter a valid email address.' })
  if (email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email } })
    if (taken) throw createError({ statusCode: 409, message: `${email} is already used by another account.` })
  }

  // Role changes are deliberately narrow.
  let role = user.role
  if (b.role && b.role !== user.role) {
    const movable = ['TEACHER', 'ADMIN']
    if (!movable.includes(user.role) || !movable.includes(b.role))
      throw createError({
        statusCode: 400,
        message: 'Only a teacher and an admin can be swapped. A super admin is changed separately, and being a parent means being a guardian of a child.',
      })
    if (user.email === PERMANENT_SUPER_ADMIN)
      throw createError({ statusCode: 403, message: 'That account cannot be changed.' })
    if (!isSuperAdmin(actor) && user.id === actor.id)
      throw createError({ statusCode: 403, message: 'You cannot change your own role.' })
    role = b.role
  }

  const before = {
    full_name: user.full_name, nickname: user.nickname, email: user.email,
    phone: user.phone, ic_number: user.ic_number, role: user.role,
  }

  // Only fields actually sent are touched. A field left out means "leave it alone", and
  // an empty string means "clear it" — otherwise a form that happens not to carry the
  // phone number wipes it, which is a poor outcome for a screen whose whole job is
  // correcting one mistyped detail.
  const text = (k: string) => (k in b ? (String(b[k] ?? '').trim() || null) : undefined)

  // A promoted teacher keeps their classroom assignments: an admin sees the whole branch
  // anyway, and nothing is lost if they move back.
  const updated = await prisma.user.update({
    where: { id },
    data: {
      full_name: b.full_name.trim(),
      nickname: text('nickname'),
      email,
      phone: text('phone'),
      ic_number: text('ic_number'),
      role: role as any,
    },
  })

  const after = {
    full_name: updated.full_name, nickname: updated.nickname, email: updated.email,
    phone: updated.phone, ic_number: updated.ic_number, role: updated.role,
  }
  const changed = diff(before, after)
  const signInChanged = before.email !== after.email || before.role !== after.role

  await record(event, {
    action: 'USER_PROFILE_UPDATED',
    severity: signInChanged ? 'WARNING' : 'NOTICE',
    entity: 'User', entityId: id, entityLabel: updated.full_name,
    before: changed.before, after: changed.after,
  })

  return { ok: true, email_changed: before.email !== after.email, role: updated.role }
})
