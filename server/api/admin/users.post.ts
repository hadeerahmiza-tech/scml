import bcrypt from 'bcryptjs'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

const DEFAULTS: Record<string, string> = { ADMIN: 'Admin@123', TEACHER: 'Teacher@123', PARENT: 'Parent@123' }

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'Full name is required.' })
  if (!b.email?.trim()) throw createError({ statusCode: 400, message: 'Email is required.' })
  if (!['ADMIN', 'TEACHER', 'PARENT'].includes(b.role)) throw createError({ statusCode: 400, message: 'Choose a role.' })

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
  if (Array.isArray(b.classroomIds)) {
    for (const cid of b.classroomIds) {
      await prisma.classTeacher.create({ data: { classroom_id: Number(cid), user_id: user.id } }).catch(() => {})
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
    entityLabel: user.full_name, after: { role: user.role, email, source: 'manual' },
  })
  return { ok: true, id: user.id, starting_password: DEFAULTS[b.role] }
})
