import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { storeLogo } from '~~/server/services/upload'
import { isBrandColor } from '~~/utils/brand'

/**
 * Open a branch. Super admin only — a branch admin runs a branch, they do not create one.
 *
 * The code prefixes this branch's invoice and receipt numbers, so it is short, uppercase
 * and fixed from the moment it bills anything. Address, logo and colour are required up
 * front: they are what the branch's receipts carry and what its people see on every
 * screen, and a receipt issued before they are set would go out without them.
 *
 * Multipart, because the logo travels with the form.
 */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'Nothing was received.' })
  const field = (k: string) => parts.find((p) => p.name === k && !p.filename)?.data.toString().trim() ?? ''
  const logo = parts.find((p) => p.name === 'logo' && p.data?.length)

  const name = field('name')
  const code = field('code').toUpperCase()
  const address = field('address')
  const phone = field('phone')
  const brandColor = field('brand_color')
  if (!name) throw createError({ statusCode: 400, message: 'Give the branch a name.' })
  if (!/^[A-Z0-9][A-Z0-9()*-]{1,14}$/.test(code))
    throw createError({ statusCode: 400, message: 'The code is 2–15 letters, digits or ( ) * -, starting with a letter or digit, e.g. KPKM. It prefixes this branch’s invoice numbers.' })
  if (!address) throw createError({ statusCode: 400, message: 'Enter the branch address. It is printed on receipts.' })
  if (!logo) throw createError({ statusCode: 400, message: 'Upload the branch logo.' })
  if (!isBrandColor(brandColor)) throw createError({ statusCode: 400, message: 'Choose a colour for the branch.' })

  if (await prisma.centre.findUnique({ where: { name } }))
    throw createError({ statusCode: 409, message: `A branch called "${name}" already exists.` })
  if (await prisma.centre.findUnique({ where: { code } }))
    throw createError({ statusCode: 409, message: `The code ${code} is already used by another branch.` })

  const stored = await storeLogo(logo.data, logo.filename || 'logo.png', actor.id)

  const centre = await prisma.centre.create({
    data: {
      name, code, address,
      phone: phone || null,
      logo_file_id: stored.id,
      brand_color: brandColor.toUpperCase(),
      // A new branch opens closed: nothing should enrol there until it is set up.
      is_active: false,
    },
  })

  await record(event, {
    action: 'CENTRE_CREATED', severity: 'WARNING', entity: 'Centre',
    entityId: centre.id, entityLabel: centre.name,
    after: { name, code, brand_color: centre.brand_color, logo_file_id: stored.id, is_active: false },
  })

  return { ok: true, id: centre.id }
})
