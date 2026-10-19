import { getSetting } from '~~/server/utils/settings'

/** No auth — the login page and kiosk need the centre name before anyone signs in. */
export default defineEventHandler(async () => {
  return { group_name: await getSetting<string>('group_name') }
})
