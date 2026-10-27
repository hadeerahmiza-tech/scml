import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { getSettings } from '~~/server/utils/settings'

const ALLOWED: Record<string, (v: any) => any> = {
  photos_enabled: (v) => !!v,
  fever_threshold: (v) => {
    const n = Number(v)
    if (!(n >= 34 && n <= 42)) throw createError({ statusCode: 400, message: 'Fever threshold must be between 34 and 42 °C.' })
    return n
  },
  attendance_mode: (v) => {
    if (!['DEVICE', 'MANUAL', 'HYBRID'].includes(v))
      throw createError({ statusCode: 400, message: 'Attendance mode must be DEVICE, MANUAL or HYBRID.' })
    return v
  },
  group_name: (v) => String(v || '').trim().slice(0, 120) || 'Taska Si Comel',
}

/** Group-wide policy — it applies at every branch, so a super admin sets it. */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const body = await readBody(event)
  const keys = Object.keys(body).filter((k) => k in ALLOWED)
  if (!keys.length) throw createError({ statusCode: 400, message: 'Nothing to change.' })

  const before = await getSettings(keys)
  for (const key of keys) {
    const value = ALLOWED[key](body[key])
    await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  }
  const after = await getSettings(keys)

  await record(event, {
    action: 'SETTING_CHANGED', severity: 'WARNING', entity: 'Setting',
    entityLabel: keys.join(', '), before, after,
  })
  return { ok: true, ...after }
})
