/**
 * A re-entry reason as the viewer should read it. Built-in reasons are upper-case codes
 * (CLINIC, LUNCH_WITH_PARENT…) translated through reentryReason.*; one an admin added in
 * Settings is shown as typed; OTHER is whatever staff typed at the time.
 */
export const BUILTIN_REENTRY = ['CLINIC', 'LUNCH_WITH_PARENT', 'FAMILY_MATTER', 'OUTSIDE_ACTIVITY']

export function reentryReasonName(t: (k: string) => string, reason: string) {
  return BUILTIN_REENTRY.includes(reason) ? t('reentryReason.' + reason) : reason
}

export function reentryReasonLabel(t: (k: string) => string, reason: string, note?: string | null) {
  if (reason === 'OTHER') return note || t('reentryReason.OTHER')
  const name = reentryReasonName(t, reason)
  return note ? `${name} — ${note}` : name
}
