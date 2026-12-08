import { prisma } from './prisma'

/** The built-in re-entry reasons, translated on screen (reentryReason.* in i18n). */
export const BUILTIN_REENTRY_REASONS = ['CLINIC', 'LUNCH_WITH_PARENT', 'FAMILY_MATTER', 'OUTSIDE_ACTIVITY'] as const

/** Defaults used when nobody has touched the setting. */
const DEFAULTS: Record<string, any> = {
  photos_enabled: true,
  fever_threshold: 37.5,
  attendance_mode: 'MANUAL',
  group_name: 'Taska Si Comel',
  audit_retention_days: 2555,
  // A child who was checked out (a clinic visit, lunch with a parent) may come back the same day.
  reentry_enabled: true,
  // Upper-case codes are the built-in reasons, shown in the reader's language; anything else
  // an admin adds is shown exactly as typed. "Other" (type a reason) is always offered too.
  reentry_reasons: [...BUILTIN_REENTRY_REASONS],
}

/** Whether a checked-out child may come back today, and the reasons staff choose from. */
export async function reentryPolicy() {
  const s = await getSettings(['reentry_enabled', 'reentry_reasons'])
  return {
    enabled: s.reentry_enabled !== false,
    reasons: (Array.isArray(s.reentry_reasons) ? s.reentry_reasons : []).map(String) as string[],
  }
}

/**
 * Settings a branch answers for itself, kept in CentreSetting rather than Setting.
 *
 * Only banking: each centre collects into its own account, so one shared account number
 * would send a family's money to the wrong branch. Fever threshold, attendance mode and
 * photo consent are policy for the whole group and stay group-wide.
 */
export const CENTRE_KEYS = ['bank_name', 'bank_holder', 'bank_account', 'duitnow'] as const

export async function getCentreSettings(centreId: number, keys: readonly string[] = CENTRE_KEYS) {
  const rows = await prisma.centreSetting.findMany({
    where: { centre_id: centreId, key: { in: [...keys] } },
  })
  const found = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  // No default for a bank account: a blank field is honest, a guessed one is dangerous.
  return Object.fromEntries(keys.map((k) => [k, k in found ? found[k] : null]))
}

export async function getSetting<T = any>(key: string): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } })
  return (row ? (row.value as T) : DEFAULTS[key]) as T
}

export async function getSettings(keys: string[]) {
  const rows = await prisma.setting.findMany({ where: { key: { in: keys } } })
  const found = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return Object.fromEntries(keys.map((k) => [k, k in found ? found[k] : DEFAULTS[k]]))
}

/** Photos can be switched off centre-wide, e.g. while storage is unconfigured. */
export async function photosEnabled() {
  return (await getSetting<boolean>('photos_enabled')) !== false
}

export async function assertPhotosEnabled() {
  if (!(await photosEnabled())) {
    throw createError({
      statusCode: 403,
      message: 'Photo uploads are switched off for this centre. An admin can turn them back on in Settings.',
    })
  }
}
