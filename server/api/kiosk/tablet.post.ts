import { requireAdmin } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { resolveScope } from '~~/server/utils/centre'
import { approveTablet, forgetTablet } from '~~/server/utils/kioskTablet'

/**
 * Turn card sign-in on or off for the tablet this request comes from. Only an admin
 * signed in with their password: a card session cannot approve tablets.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  if (actor.kiosk)
    throw createError({ statusCode: 403, message: 'Sign in with your password to change this.' })
  const { on } = (await readBody(event).catch(() => null)) || {}

  if (on) {
    const scope = await resolveScope(event)
    await approveTablet(event, { centres: scope.kind === 'all' ? null : scope.ids, by: actor.id })
  } else {
    forgetTablet(event)
  }
  await record(event, {
    action: on ? 'KIOSK_TABLET_APPROVED' : 'KIOSK_TABLET_REMOVED', severity: 'WARNING',
    entity: 'Setting', entityLabel: 'card sign-in tablet',
    after: { user_agent: getRequestHeader(event, 'user-agent') || null },
  })
  return { approved: !!on }
})
