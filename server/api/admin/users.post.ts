import bcrypt from 'bcryptjs'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, isInScope, singleCentre } from '~~/server/utils/centre'

const DEFAULTS: Record<string, string> = { ADMIN: 'Admin@123', TEACHER: 'Teacher@123', PARENT: 'Parent@123' }

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'Full name is required.' })
  if (!b.email?.trim()) throw createError({ statusCode: 400, message: 'Email is required.' })
  if (!['ADMIN', 'TEACHER', 'PARENT'].includes(b.role)) throw createError({ statusCode: 400, message: 'Choose a role.' })

  /**
   * Which branches they work at, settled before the account exists.
   *
   * Without this a new teacher was created with no UserCentre row at all, signed in
   * perfectly well, and then saw an empty system — no classrooms, no children, every
   * badge zero — with nothing to say why. A staff account with no branch is not a
   * useful state, so it is refused here rather than left to be noticed later.
   *
   * A parent is the exception, and deliberately: their branches are the ones their
   * children attend, derived at query time so nothing falls out of step when a child
   * moves. There is no membership to set, and a parent with nobody linked yet simply
   * has no branch until a child is.
   */
  const scope = await resolveScope(event)
  let centreIds: number[] = []
  if (b.role !== 'PARENT') {
    const asked = [...new Set((Array.isArray(b.centreIds) ? b.centreIds : []).map(Number).filter(Boolean))]
    // A single-branch admin need not be asked which one; there is only one answer.
    centreIds = asked.length ? asked : [singleCentre(scope)].filter(Boolean) as number[]
    if (!centreIds.length)
      throw createError({ statusCode: 400, message: 'Choose which branch this person works at.' })
    for (const cid of centreIds) if (!isInScope(scope, cid))
      throw createError({ statusCode: 403, message: 'That branch is not one of yours.' })
  } else if (Array.isArray(b.centreIds) && b.centreIds.length) {
    throw createError({
      statusCode: 400,
      message: 'A parent belongs to the branches their children attend — link a child rather than setting a branch.',
    })
  }

  const email = String(b.email).toLowerCase().trim()
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, full_name: true, deleted_at: true },
  })
  if (existing) {
    // A deactivated account still holds the email, so re-adding the same person hit a
    // dead end. Offer to bring the account back instead of demanding a different address.
    if (existing.deleted_at)
      throw createError({
        statusCode: 409,
        data: { reactivatable: true, kind: 'user', id: existing.id, name: existing.full_name },
        message: `${existing.full_name} already has an account on ${email} that was deactivated. Reactivate it and correct the details rather than making a second one.`,
      })
    throw createError({ statusCode: 409, message: `${email} already has an account.` })
  }

  const user = await prisma.user.create({
    data: {
      full_name: b.full_name.trim(), email, phone: b.phone || null, role: b.role,
      ic_number: b.ic_number || null, status: 'ACTIVE',
      start_date: b.start_date ? new Date(b.start_date) : null,
      // A starting password so the account can be used immediately; they must change it.
      password_hash: bcrypt.hashSync(DEFAULTS[b.role], 10), must_change_pw: true,
    },
  })
  if (centreIds.length) {
    // One of them is primary: where they land at sign-in. Theirs if they named a valid
    // one, otherwise the first, matching how users/centres.put.ts resolves it.
    const askedPrimary = Number(b.primaryCentreId) || 0
    const primary = centreIds.includes(askedPrimary) ? askedPrimary : centreIds[0]
    await prisma.userCentre.createMany({
      data: centreIds.map((centre_id) => ({ user_id: user.id, centre_id, is_primary: centre_id === primary })),
    })
  }
  if (Array.isArray(b.classroomIds) && b.classroomIds.length) {
    // Only rooms at a branch they actually work at. Looked up rather than trusted: the
    // id arrives from the client, and ClassTeacher carries no branch of its own to check.
    const rooms = await prisma.classroom.findMany({
      where: { id: { in: b.classroomIds.map(Number).filter(Boolean) }, centre_id: { in: centreIds } },
      select: { id: true },
    })
    for (const r of rooms) {
      await prisma.classTeacher.create({ data: { classroom_id: r.id, user_id: user.id } }).catch(() => {})
    }
  }
  if (b.role === 'PARENT' && Array.isArray(b.childIds)) {
    for (const cid of b.childIds) {
      const child = await prisma.child.findUnique({ where: { id: Number(cid) } })
      if (child) await prisma.childGuardian.create({
        data: {
          child_id: child.id, user_id: user.id, name: user.full_name,
          relationship: b.relationship || 'GUARDIAN', phone: b.phone || '', email,
          is_primary: false, is_billing: false,
        },
      })
    }
  }
  await record(event, {
    action: 'USER_CREATED', severity: 'NOTICE', entity: 'User', entityId: user.id,
    entityLabel: user.full_name,
    after: { role: user.role, email, source: 'manual', branches: centreIds.length || 'from their children' },
  })
  return { ok: true, id: user.id, starting_password: DEFAULTS[b.role] }
})
