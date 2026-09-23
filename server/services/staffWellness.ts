import { prisma } from '../utils/prisma'
import { today, feverThreshold } from './attendance'
import { firstName } from '../utils/time'
import { pickGreeting } from './greeting'
import { notify } from './notify'
import type { CaptureMethod } from '@prisma/client'

/**
 * A staff card tap: temperature + a friendly greeting, kept separate from
 * Attendance (which is child-only). One row per person per day — a second
 * tap just re-shows the same day's result rather than asking again.
 */
export async function handleStaffTap(opts: { userId: number; method: CaptureMethod; deviceId?: number | null }) {
  const user = await prisma.user.findUnique({ where: { id: opts.userId } })
  if (!user) return null

  const date = today()
  let check = await prisma.staffWellnessCheck.findUnique({ where: { user_id_date: { user_id: user.id, date } } })

  if (!check) {
    check = await prisma.staffWellnessCheck.create({
      data: { user_id: user.id, date, method: opts.method, device_id: opts.deviceId ?? null },
    })
  }

  const display_name = user.nickname || firstName(user.full_name)

  if (check.celsius == null) {
    return {
      result: 'STAFF_NEED_TEMP' as const,
      checkId: check.id,
      staff: { id: user.id, name: user.full_name, nickname: display_name },
      display: `Hi ${display_name}!`.slice(0, 32),
      led: 'YELLOW' as const,
    }
  }

  // Already checked in today — tapping again just re-shows the greeting.
  const greeting = await pickGreeting(display_name, Number(check.celsius))
  return {
    result: 'STAFF_CHECKED' as const,
    staff: { id: user.id, name: user.full_name, nickname: display_name },
    celsius: Number(check.celsius), is_fever: check.is_fever, greeting,
    display: (check.is_fever ? `FEVER ${check.celsius}C` : `OK ${check.celsius}C`).slice(0, 32),
    led: check.is_fever ? 'RED' as const : 'GREEN' as const,
  }
}

export async function recordStaffTemperature(opts: { checkId: number; celsius: number; method: CaptureMethod }) {
  if (!(opts.celsius >= 34 && opts.celsius <= 42))
    throw createError({ statusCode: 400, message: 'Temperature must be between 34.0 and 42.0 °C.' })

  const threshold = await feverThreshold()
  const is_fever = opts.celsius >= threshold

  const check = await prisma.staffWellnessCheck.update({
    where: { id: opts.checkId },
    data: { celsius: opts.celsius, is_fever, method: opts.method },
    include: { user: true },
  })
  const display_name = check.user.nickname || firstName(check.user.full_name)
  // Fever keeps the serious message — no cheerful greeting alongside a warning.
  const greeting = is_fever ? undefined : await pickGreeting(display_name, opts.celsius)

  if (is_fever) {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', deleted_at: null } })
    await notify(admins.map((a) => a.id), {
      title: `Fever — ${check.user.full_name}`,
      body: `${opts.celsius.toFixed(1)} °C recorded at check-in.`,
      kind: 'URGENT', entity: 'StaffWellnessCheck', entityId: check.id,
    })
  }

  return {
    result: 'STAFF_CHECKED' as const,
    staff: { id: check.user.id, name: check.user.full_name, nickname: display_name },
    celsius: opts.celsius, is_fever, greeting,
    display: (is_fever ? `FEVER ${opts.celsius}C` : `OK ${opts.celsius}C`).slice(0, 32),
    led: is_fever ? 'RED' as const : 'GREEN' as const,
  }
}
