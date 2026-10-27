import { requireAdmin, isSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

/** Never removable, however the request is shaped. */
const PERMANENT_SUPER_ADMIN = 'hadeerahmiza@gmail.com'

/**
 * Erase a person permanently — for an account created by mistake, which is the case the
 * centre actually runs into. Deactivating (`users/status.put.ts`) stays the normal path
 * for someone who has left.
 *
 * Entries they recorded survive: `recorded_by` and `check_in_by` are plain integers with
 * no foreign key, so the care log or check-in stays and the author shows as a removed
 * user. The audit trail survives too, because it copies the actor's name, role and email
 * in as text rather than pointing at the row.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const reason = String(b.reason || '').trim()

  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })
  if (reason.length < 5)
    throw createError({ statusCode: 400, message: 'Say why this is being removed — it is kept in the audit log.' })

  const scope = await resolveScope(event)
  await assertManageableUser(scope, actor, id)

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  if (user.id === actor.id)
    throw createError({ statusCode: 403, message: 'You cannot remove your own account.' })
  if (user.email === PERMANENT_SUPER_ADMIN)
    throw createError({ statusCode: 403, message: 'That account cannot be removed.' })
  if (user.role === 'SUPER_ADMIN' && !isSuperAdmin(actor))
    throw createError({ statusCode: 403, message: 'Only a super admin can remove a super admin.' })
  if (user.role === 'SUPER_ADMIN') {
    const others = await prisma.user.count({ where: { role: 'SUPER_ADMIN', deleted_at: null, id: { not: id } } })
    if (!others)
      throw createError({ statusCode: 409, message: 'That is the last super admin — the group would have nobody overseeing it.' })
  }

  const [guardianships, announcements, memos] = await Promise.all([
    prisma.childGuardian.count({ where: { user_id: id } }),
    prisma.announcement.count({ where: { created_by: id } }),
    prisma.parentMemo.count({ where: { parent_id: id } }),
  ])

  // An author's newsletters would be orphaned rather than removed, so that is a super
  // admin's call — otherwise a branch admin could strand group-wide posts.
  if (announcements > 0 && !isSuperAdmin(actor))
    throw createError({
      statusCode: 403,
      message: `${user.full_name} wrote ${announcements} newsletter(s). Only a super admin can remove an author — deactivate them instead.`,
    })

  const snapshot = JSON.parse(JSON.stringify({
    user: {
      id: user.id, full_name: user.full_name, nickname: user.nickname,
      email: user.email, phone: user.phone, role: user.role, status: user.status,
      ic_number: user.ic_number, created_at: user.created_at, last_login_at: user.last_login_at,
    },
    destroyed: { guardianships, announcements, memos },
  }))

  await prisma.user.delete({ where: { id } })

  await record(event, {
    action: 'USER_REMOVED', severity: 'CRITICAL', entity: 'User',
    entityId: id, entityLabel: user.full_name,
    before: snapshot, reason,
  })

  return { ok: true, destroyed: { guardianships, announcements, memos } }
})
