import { prisma } from '../utils/prisma'

/** MYT hour decides which category of greeting fits, falling back to GENERAL. */
function categoryForNow(): 'MORNING' | 'AFTERNOON' | 'EVENING' {
  const myt = new Date(Date.now() + 8 * 3600 * 1000)
  const h = myt.getUTCHours()
  if (h < 12) return 'MORNING'
  if (h < 18) return 'AFTERNOON'
  return 'EVENING'
}

const FALLBACK = 'Hello {name}, hope you have a good day!'

/**
 * Picks one active, time-appropriate greeting and fills in {name} / {temp}.
 * Shown on the kiosk screen, not the physical LCD (which keeps its own short
 * `display` text — a 16x2 screen has no room for a sentence).
 */
export async function pickGreeting(name: string, celsius?: number | null) {
  const category = categoryForNow()
  let pool = await prisma.greetingMessage.findMany({
    where: { active: true, category: { in: [category, 'GENERAL'] } },
  })
  if (!pool.length) pool = await prisma.greetingMessage.findMany({ where: { active: true } })

  const template = pool.length ? pool[Math.floor(Math.random() * pool.length)].text : FALLBACK
  return template
    .replaceAll('{name}', name)
    .replaceAll('{temp}', celsius != null ? celsius.toFixed(1) : '—')
}
