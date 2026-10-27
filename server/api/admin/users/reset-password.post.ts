import bcrypt from 'bcryptjs'
import { requireAdmin, startingPassword } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

/** Admin only — resets a forgotten password to a new one-off starting password, shown
 *  once to the admin to pass on. They must change it at next sign-in, same as a
 *  brand-new account.
 *
 *  A reset hands the account to whoever asked for it until its owner signs in. That is
 *  why it is confined to people wholly within this admin's branches, and never reaches a
 *  super admin. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })
  await assertManageableUser(await resolveScope(event), actor, id)

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  if (user.role === 'SUPER_ADMIN') throw createError({ statusCode: 403, message: 'This account’s password cannot be reset here.' })
  const starting = startingPassword()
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
