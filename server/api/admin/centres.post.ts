import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/**
 * Open a branch. Super admin only — a branch admin runs a branch, they do not create one.
 *
 * The code prefixes this branch's invoice and receipt numbers, so it is short, uppercase
 * and fixed from the moment it bills anything.
 */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const b = await readBody(event)

  const name = String(b.name || '').trim()
  const code = String(b.code || '').trim().toUpperCase()
  if (!name) throw createError({ statusCode: 400, message: 'Give the branch a name.' })
  if (!/^[A-Z0-9]{2,8}$/.test(code))
    throw createError({ statusCode: 400, message: 'The code is 2–8 letters or digits, e.g. KPKM. It prefixes this branch’s invoice numbers.' })

  if (await prisma.centre.findUnique({ where: { name } }))
    throw createError({ statusCode: 409, message: `A branch called "${name}" already exists.` })
  if (await prisma.centre.findUnique({ where: { code } }))
    throw createError({ statusCode: 409, message: `The code ${code} is already used by another branch.` })

  const centre = await prisma.centre.create({
    data: {
      name, code,
      address: b.address?.trim() || null,
      phone: b.phone?.trim() || null,
      // A new branch opens closed: nothing should enrol there until it is set up.
      is_active: false,
    },
  })

  await record(event, {
    action: 'CENTRE_CREATED', severity: 'WARNING', entity: 'Centre',
    entityId: centre.id, entityLabel: centre.name,
    after: { name, code, is_active: false },
  })

  return { ok: true, id: centre.id }
})
