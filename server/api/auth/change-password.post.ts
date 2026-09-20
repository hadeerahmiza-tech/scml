import bcrypt from 'bcryptjs'
import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

const WEAK = ['Admin@123', 'Teacher@123', 'Parent@123', 'password', '12345678']

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const { current, next } = await readBody(event)

  const user = await prisma.user.findUnique({ where: { id: actor.id } })
  if (!user) throw createError({ statusCode: 404, message: 'Account not found.' })

  // Someone on a starting password has nothing to prove yet.
  if (user.password_hash && !user.must_change_pw) {
    if (!current || !(await bcrypt.compare(String(current), user.password_hash)))
      throw createError({ statusCode: 400, message: 'Your current password is not correct.' })
  }

  const pw = String(next || '')
  if (pw.length < 8) throw createError({ statusCode: 400, message: 'Use at least 8 characters.' })
  if (WEAK.includes(pw)) throw createError({ statusCode: 400, message: 'That is a starting password. Choose something only you know.' })
  if (user.password_hash && await bcrypt.compare(pw, user.password_hash))
    throw createError({ statusCode: 400, message: 'That is your current password. Choose a different one.' })

  await prisma.user.update({
    where: { id: user.id },
    data: { password_hash: bcrypt.hashSync(pw, 10), must_change_pw: false },
  })
  await record(event, {
    action: 'PASSWORD_CHANGED', severity: 'WARNING', entity: 'User',
    entityId: user.id, entityLabel: user.full_name,
  })
  return { ok: true }
})
