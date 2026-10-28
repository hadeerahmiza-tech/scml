import bcrypt from 'bcryptjs'
import { requireAdmin, startingPassword } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, isInScope, singleCentre } from '~~/server/utils/centre'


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
   * A parent gets exactly one: their home branch, the one the admin creating them runs.
   * Moving them to another later is a super admin's job.
   */
  const scope = await resolveScope(event)
  const asked = [...new Set((Array.isArray(b.centreIds) ? b.centreIds : []).map(Number).filter(Boolean))]
  // A single-branch admin need not be asked which one; there is only one answer.
  const centreIds: number[] = asked.length ? asked : [singleCentre(scope)].filter(Boolean) as number[]
  if (!centreIds.length)
    throw createError({
      statusCode: 400,
      message: b.role === 'PARENT' ? 'Choose this parent’s home branch.' : 'Choose which branch this person works at.',
    })
  if (b.role === 'PARENT' && centreIds.length > 1)
    throw createError({ statusCode: 400, message: 'A parent has one home branch.' })
  for (const cid of centreIds) if (!isInScope(scope, cid))
    throw createError({ statusCode: 403, message: 'That branch is not one of yours.' })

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

  // A parent is linked only to children at their home branch: a child elsewhere belongs
  // to a family there. Checked before the account exists, so a refusal leaves nothing.
  const askedChildren = b.role === 'PARENT' && Array.isArray(b.childIds)
    ? [...new Set<number>(b.childIds.map(Number).filter(Boolean))] : []
  const kids = askedChildren.length
    ? await prisma.child.findMany({ where: { id: { in: askedChildren }, centre_id: { in: centreIds }, deleted_at: null } })
    : []
  if (kids.length !== askedChildren.length)
    throw createError({ statusCode: 400, message: 'Only children at this parent’s branch can be linked.' })

  const starting = startingPassword(b.role)
  const user = await prisma.user.create({
    data: {
      full_name: b.full_name.trim(), email, phone: b.phone || null, role: b.role,
      status: 'ACTIVE',
      start_date: b.start_date ? new Date(b.start_date) : null,
      // A starting password so the account can be used immediately; they must change it.
      password_hash: bcrypt.hashSync(starting, 10), must_change_pw: true,
    },
  })
  // One of them is primary: where they land at sign-in. Theirs if they named a valid
  // one, otherwise the first, matching how users/centres.put.ts resolves it.
  const askedPrimary = Number(b.primaryCentreId) || 0
  const primary = centreIds.includes(askedPrimary) ? askedPrimary : centreIds[0]
  await prisma.userCentre.createMany({
    data: centreIds.map((centre_id) => ({ user_id: user.id, centre_id, is_primary: centre_id === primary })),
  })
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
  for (const child of kids) {
    await prisma.childGuardian.create({
      data: {
        child_id: child.id, user_id: user.id, name: user.full_name,
        relationship: b.relationship || 'GUARDIAN', phone: b.phone || '', email,
        is_primary: false, is_billing: false,
      },
    })
  }
  await record(event, {
    action: 'USER_CREATED', severity: 'NOTICE', entity: 'User', entityId: user.id,
    entityLabel: user.full_name,
    after: { role: user.role, email, source: 'manual', branches: centreIds.length },
  })
  return { ok: true, id: user.id, starting_password: starting }
})
