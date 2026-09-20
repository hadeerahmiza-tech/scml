import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  await record(event, { action: 'LOGOUT', severity: 'INFO', entity: 'User' })
  deleteCookie(event, 'sc_token', { path: '/' })
  return { ok: true }
})
