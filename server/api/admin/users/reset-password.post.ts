import bcrypt from 'bcryptjs'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

const DEFAULTS: Record<string, string> = { ADMIN: 'Admin@123', TEACHER: 'Teacher@123', PARENT: 'Parent@123' }

/** Admin only — resets a forgotten password back to the role's starting password.
 *  They must change it again at next sign-in, same as a brand-new account. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  const starting = DEFAULTS[user.role]
  await prisma.user.update({
    where: { id },
    data: { password_hash: bcrypt.hashSync(starting, 10), must_change_pw: true },
  })

  await record(event, {
    action: 'PASSWORD_RESET', severity: 'WARNING', entity: 'User',
    entityId: id, entityLabel: user.full_name,
  })

  return { ok: true, starting_password: starting }
})
