/**
 * Default greeting pool shown on the kiosk when someone taps in.
 * Production-safe: reference content only, no accounts or children.
 */
import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const DEFAULTS = [
  ['Hello {name}, you look good today!', 'GENERAL'],
  ['Hi {name}! Temperature is {temp}°C. Hope you have a great day!', 'GENERAL'],
  ['Welcome, {name}!', 'GENERAL'],
  ['Great to see you, {name}!', 'GENERAL'],
  ['{name} is here! Let’s have a wonderful day.', 'GENERAL'],
  ['Good morning, {name}!', 'MORNING'],
  ['Rise and shine, {name}!', 'MORNING'],
  ['Morning, {name}! Ready for a fun day?', 'MORNING'],
  ['Good afternoon, {name}!', 'AFTERNOON'],
  ['Good evening, {name}!', 'EVENING'],
]

if ((await prisma.greetingMessage.count()) === 0) {
  for (const [text, category] of DEFAULTS) {
    await prisma.greetingMessage.create({ data: { text, category } })
  }
  console.log(`Seeded ${DEFAULTS.length} greeting messages.`)
} else {
  console.log('Greeting messages already exist, skipping.')
}
await prisma.$disconnect()
