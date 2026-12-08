import { requireStaff } from '~~/server/utils/auth'
import { kioskPinHash } from '~~/server/utils/kioskPin'

/** Whether leaving the check-in screen needs the kiosk PIN. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  return { pin: !!(await kioskPinHash()) }
})
