import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { storeLogo } from '~~/server/services/upload'
import { deleteFile } from '~~/server/services/storage'
import { record } from '~~/server/utils/audit'

/** Replace a branch's logo. Receipts already downloaded keep the old one; new ones get this. */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No logo was received.' })

  const id = Number(parts.find((p) => p.name === 'centreId')?.data.toString())
  const file = parts.find((p) => p.name === 'logo' && p.data?.length)
  if (!id) throw createError({ statusCode: 400, message: 'Branch ID is required.' })
  if (!file) throw createError({ statusCode: 400, message: 'Choose a logo.' })

  const centre = await prisma.centre.findUnique({ where: { id }, include: { logo: true } })
  if (!centre) throw createError({ statusCode: 404, message: 'That branch was not found.' })

  const stored = await storeLogo(file.data, file.filename || 'logo.png', actor.id)
  const previous = centre.logo

  await prisma.centre.update({ where: { id }, data: { logo_file_id: stored.id } })

  if (previous) {
    await deleteFile(previous.path, previous.url)
    await prisma.fileObject.delete({ where: { id: previous.id } }).catch(() => {})
  }

  await record(event, {
    action: 'CENTRE_LOGO_SET', entity: 'Centre', entityId: id,
    entityLabel: centre.name, after: { file_id: stored.id, replaced: !!previous },
  })
  return { ok: true, fileId: stored.id }
})
