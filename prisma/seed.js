import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
const prisma = new PrismaClient()

const d = (s) => { const [dd, mm, yy] = s.split('/'); return new Date(Date.UTC(+yy, +mm - 1, +dd)) }
const hash = (p) => bcrypt.hashSync(p, 10)

async function main() {
  console.log('Seeding Taska Si Comel…')

  await prisma.setting.upsert({ where: { key: 'fever_threshold' }, update: {}, create: { key: 'fever_threshold', value: 37.5 } })
  await prisma.setting.upsert({ where: { key: 'attendance_mode' }, update: {}, create: { key: 'attendance_mode', value: 'HYBRID' } })
  await prisma.setting.upsert({ where: { key: 'centre_name' }, update: {}, create: { key: 'centre_name', value: 'Taska Si Comel' } })
  await prisma.setting.upsert({ where: { key: 'audit_retention_days' }, update: {}, create: { key: 'audit_retention_days', value: 2555 } })

  const users = [
    { email: 'admin@sicomel.test', full_name: 'Puan Rosnah binti Ahmad', role: 'ADMIN', pw: 'Admin@123', phone: '+60123001001' },
    { email: 'teacher@sicomel.test', full_name: 'Nur Aina binti Rahman', role: 'TEACHER', pw: 'Teacher@123', phone: '+60123001002' },
    { email: 'teacher2@sicomel.test', full_name: 'Tan Mei Ling', role: 'TEACHER', pw: 'Teacher@123', phone: '+60123001003' },
    { email: 'parent@sicomel.test', full_name: 'Mohd Hafiz bin Omar', role: 'PARENT', pw: 'Parent@123', phone: '+60198765432' },
  ]
  const U = {}
  for (const u of users) {
    U[u.email] = await prisma.user.upsert({
      where: { email: u.email }, update: {},
      create: { email: u.email, full_name: u.full_name, role: u.role, status: 'ACTIVE', phone: u.phone, password_hash: hash(u.pw) },
    })
  }

  const rooms = [
    ['Lebah Kecil', 'BABY_1', 8], ['Kupu-kupu', 'BABY_2', 10], ['Rama-rama', 'TODDLER', 12],
    ['Pelangi', 'PLAYSCHOOL', 15], ['Bintang', 'TADIKA', 18], ['Transit Ceria', 'TRANSIT', 20],
  ]
  const R = {}
  for (const [name, program, capacity] of rooms) {
    R[name] = await prisma.classroom.upsert({ where: { name }, update: {}, create: { name, program, capacity } })
  }
  for (const [room, who, lead] of [['Rama-rama', 'teacher@sicomel.test', true], ['Lebah Kecil', 'teacher@sicomel.test', true], ['Bintang', 'teacher2@sicomel.test', true]]) {
    await prisma.classTeacher.upsert({
      where: { classroom_id_user_id: { classroom_id: R[room].id, user_id: U[who].id } },
      update: {}, create: { classroom_id: R[room].id, user_id: U[who].id, is_lead: lead },
    })
  }

  const kids = [
    ['Aisyah binti Hafiz', 'Aisyah', '20260001', '14/08/2023', 'FEMALE', 'Rama-rama', 'Peanut', true, '04A1B2C3D4E5F6'],
    ['Adam bin Hafiz', 'Adam', '20260002', '03/02/2025', 'MALE', 'Lebah Kecil', null, true, '04B2C3D4E5F601'],
    ['Danial bin Zulkifli', 'Danial', '20260003', '11/05/2023', 'MALE', 'Rama-rama', null, true, '04C3D4E5F60112'],
    ['Nur Batrisyia binti Amir', 'Batrisyia', '20260004', '20/11/2023', 'FEMALE', 'Rama-rama', 'Egg; Dairy', false, null],
    ['Lee Wei Jie', 'Wei Jie', '20260005', '02/03/2024', 'MALE', 'Kupu-kupu', null, true, '04D4E5F6011223'],
    ['Priya a/p Ravi', 'Priya', '20260006', '07/10/2022', 'FEMALE', 'Pelangi', null, true, null],
    ['Muhammad Irfan bin Roslan', 'Irfan', '20260007', '15/06/2021', 'MALE', 'Bintang', 'Seafood', true, '04E5F60112233A'],
    ['Chloe Tan', 'Chloe', '20260008', '01/07/2025', 'FEMALE', 'Lebah Kecil', null, false, null],
  ]
  const C = {}
  for (const [full_name, nickname, student_id, dob, gender, room, allergies, consent, uid] of kids) {
    C[nickname] = await prisma.child.upsert({
      where: { student_id }, update: {},
      create: {
        full_name, nickname, student_id, dob: d(dob), gender,
        program: R[room].program, classroom_id: R[room].id, enrolled_on: d('05/01/2026'),
        allergies, photo_consent: consent, nfc_uid: uid, status: 'ACTIVE',
      },
    })
  }
  // New children carry on from the seeded student IDs.
  await prisma.studentIdCounter.upsert({
    where: { year: 2026 }, update: {}, create: { year: 2026, last: kids.length },
  })

  const gset = [
    ['Aisyah', 'Mohd Hafiz bin Omar', 'FATHER', '+60198765432', 'parent@sicomel.test', true],
    ['Adam', 'Mohd Hafiz bin Omar', 'FATHER', '+60198765432', 'parent@sicomel.test', true],
    ['Danial', 'Siti Zulaikha binti Kamal', 'MOTHER', '+60177654321', null, true],
    ['Batrisyia', 'Amir bin Hassan', 'FATHER', '+60123334444', null, true],
    ['Wei Jie', 'Lee Chong Wei', 'FATHER', '+60165556666', null, true],
    ['Priya', 'Ravi a/l Kumar', 'FATHER', '+60112223333', null, true],
    ['Irfan', 'Roslan bin Ibrahim', 'FATHER', '+60134445555', null, true],
    ['Chloe', 'Tan Mei Fong', 'MOTHER', '+60187778888', null, true],
  ]
  for (const [nick, name, rel, phone, email, primary] of gset) {
    const exists = await prisma.childGuardian.findFirst({ where: { child_id: C[nick].id, phone } })
    if (!exists) {
      await prisma.childGuardian.create({
        data: {
          child_id: C[nick].id, name, relationship: rel, phone, email,
          user_id: email ? U[email]?.id : null, is_primary: primary, is_billing: primary,
        },
      })
    }
  }

  // A device so the kiosk has something to talk to
  const devExists = await prisma.device.findFirst({ where: { name: 'Pintu Depan' } })
  if (!devExists) {
    await prisma.device.create({
      data: { name: 'Pintu Depan', location: 'Main entrance', api_key_hash: hash('sicomel-device-key-001'), last_seen_at: new Date() },
    })
  }

  // Audit entries so the viewer is not empty on first run
  if ((await prisma.auditLog.count()) === 0) {
    const now = Date.now()
    const entries = [
      ['CHILD_CREATED', 'NOTICE', 'Child', 'Aisyah binti Hafiz', 6],
      ['CHILD_MOVE_CLASS', 'NOTICE', 'Child', 'Danial bin Zulkifli', 5],
      ['LOGIN_FAILED', 'WARNING', 'User', 'unknown@sicomel.test', 4],
      ['SETTING_CHANGED', 'WARNING', 'Setting', 'fever_threshold', 3],
      ['EXPORT_GENERATED', 'NOTICE', 'Export', 'Children list', 2],
      ['ATTENDANCE_EDITED', 'NOTICE', 'Attendance', 'Aisyah binti Hafiz', 1],
    ]
    for (const [action, severity, entity, label, daysAgo] of entries) {
      await prisma.auditLog.create({
        data: {
          action, severity, entity, entity_label: label,
          user_id: U['admin@sicomel.test'].id, actor_name: 'Puan Rosnah binti Ahmad',
          actor_role: 'ADMIN', actor_email: 'admin@sicomel.test',
          reason: action === 'ATTENDANCE_EDITED' ? 'Parent confirmed arrival was 7:50, clock was wrong' : null,
          before: action === 'ATTENDANCE_EDITED' ? { check_in_at: '08:15' } : undefined,
          after: action === 'ATTENDANCE_EDITED' ? { check_in_at: '07:50' } : undefined,
          ip: 'local',
          created_at: new Date(now - daysAgo * 86400000),
        },
      })
    }
  }

  console.log('Seed complete.')
  console.log('  admin@sicomel.test   / Admin@123')
  console.log('  teacher@sicomel.test / Teacher@123')
  console.log('  parent@sicomel.test  / Parent@123')
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
