import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { isBrandColor } from '~~/utils/brand'

/**
 * Rename a branch, change its contact details or colour, or close it. The logo has its
 * own endpoint, centres/logo, because it is a file.
 *
 * The name is always editable, including the first branch's. The code is not, once it has
 * prefixed an invoice: past invoice numbers have to stay traceable to where they were
 * issued. Closing keeps every record — it only stops the branch being used.
 */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Branch ID is required.' })

  const centre = await prisma.centre.findUnique({ where: { id } })
  if (!centre) throw createError({ statusCode: 404, message: 'That branch was not found.' })

  const name = b.name !== undefined ? String(b.name).trim() : centre.name
  if (!name) throw createError({ statusCode: 400, message: 'Give the branch a name.' })
  if (name !== centre.name && await prisma.centre.findUnique({ where: { name } }))
    throw createError({ statusCode: 409, message: `A branch called "${name}" already exists.` })

  let code = centre.code
  if (b.code !== undefined && String(b.code).trim().toUpperCase() !== centre.code) {
    const invoices = await prisma.invoice.count({ where: { centre_id: id } })
    if (invoices)
      throw createError({
        statusCode: 409,
        message: `${centre.code} already prefixes ${invoices} invoice number(s), so it cannot be changed. The branch name can be.`,
      })
    code = String(b.code).trim().toUpperCase()
    if (!/^[A-Z0-9][A-Z0-9()*-]{1,14}$/.test(code))
      throw createError({ statusCode: 400, message: 'The code is 2–15 letters, digits or ( ) * -, starting with a letter or digit.' })
    if (await prisma.centre.findUnique({ where: { code } }))
      throw createError({ statusCode: 409, message: `The code ${code} is already used by another branch.` })
  }

  // Receipts print the address, so once set it can be changed but not cleared.
  const address = b.address !== undefined ? (String(b.address).trim() || null) : centre.address
  if (!address && centre.address)
    throw createError({ statusCode: 400, message: 'The address cannot be blank. It is printed on receipts.' })

  if (b.brand_color !== undefined && !isBrandColor(b.brand_color))
    throw createError({ statusCode: 400, message: 'Choose a colour for the branch.' })
  const brandColor = b.brand_color !== undefined ? String(b.brand_color).toUpperCase() : centre.brand_color

  // Closing the last open branch would leave nowhere to enrol anyone.
  const closing = b.is_active === false && centre.is_active
  if (closing) {
    const open = await prisma.centre.count({ where: { is_active: true, id: { not: id } } })
    if (!open) throw createError({ statusCode: 409, message: 'That is the only open branch.' })
  }

  const before = {
    name: centre.name, code: centre.code, address: centre.address, phone: centre.phone,
    brand_color: centre.brand_color, is_active: centre.is_active,
  }
  const updated = await prisma.centre.update({
    where: { id },
    data: {
      name, code,
      address,
      phone: b.phone !== undefined ? (String(b.phone).trim() || null) : centre.phone,
      brand_color: brandColor,
      is_active: b.is_active !== undefined ? !!b.is_active : centre.is_active,
    },
  })
  const after = {
    name: updated.name, code: updated.code, address: updated.address, phone: updated.phone,
    brand_color: updated.brand_color, is_active: updated.is_active,
  }
  const changed = diff(before, after)

  await record(event, {
    action: closing ? 'CENTRE_CLOSED' : 'CENTRE_UPDATED', severity: 'WARNING',
    entity: 'Centre', entityId: id, entityLabel: updated.name,
    before: changed.before, after: changed.after,
  })

  return { ok: true }
})
