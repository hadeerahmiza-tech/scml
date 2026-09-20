/**
 * Creates the first real admin on a fresh database — no demo children, no demo staff.
 * Run this against production instead of the seed files.
 *
 *   node prisma/create-admin.js "Puan Rosnah" admin@yourcentre.my
 *
 * It prints a random starting password once. The account is forced to change it
 * at first sign-in, so the printed value stops working immediately after.
 */
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'

const prisma = new PrismaClient()
const [name, email] = process.argv.slice(2)

if (!name || !email) {
  console.error('Usage: node prisma/create-admin.js "Full Name" email@example.com')
  process.exit(1)
}

const password = randomBytes(9).toString('base64url')

const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })
if (existing) {
  console.error(`${email} already exists (${existing.role}). Nothing was changed.`)
  process.exit(1)
}

const user = await prisma.user.create({
  data: {
    full_name: name,
    email: email.toLowerCase(),
    role: 'ADMIN',
    status: 'ACTIVE',
    password_hash: bcrypt.hashSync(password, 10),
    must_change_pw: true,
  },
})

// Settings the app reads on day one; the centre edits them later.
for (const [key, value] of [
  ['fever_threshold', 37.5],
  // No card reader yet, so the kiosk opens straight to the manual class grid.
  // Change to 'HYBRID' in Settings once the ESP32 is installed.
  ['attendance_mode', 'MANUAL'],
  ['centre_name', 'Taska Si Comel'],
  ['audit_retention_days', 2555],
]) {
  await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } })
}

console.log('\nAdmin created.\n')
console.log(`  Email:    ${user.email}`)
console.log(`  Password: ${password}`)
console.log('\nSign in with this once — you will be asked to set your own password immediately.')
console.log('This password is not stored anywhere and cannot be shown again.\n')

await prisma.$disconnect()
