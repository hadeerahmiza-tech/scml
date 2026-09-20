import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()
const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) }

async function main() {
  console.log('Seeding activities, progress, newsletter and billing…')

  // Kurikulum PERMATA Negara learning domains
  const domains = [
    ['KPN_FIZIKAL', 'Physical & aesthetic development', 'Perkembangan Fizikal dan Estetika', 1],
    ['KPN_BAHASA', 'Language & communication', 'Bahasa dan Komunikasi', 2],
    ['KPN_KOGNITIF', 'Cognitive development', 'Perkembangan Kognitif', 3],
    ['KPN_SOSIOEMOSI', 'Social & emotional', 'Sosioemosi', 4],
    ['KPN_KEROHANIAN', 'Spiritual & moral', 'Kerohanian dan Moral', 5],
    ['KPN_SAHSIAH', 'Personality & identity', 'Sahsiah dan Jati Diri', 6],
  ]
  const D = {}
  for (const [code, en, bm, o] of domains) {
    D[code] = await prisma.learningDomain.upsert({
      where: { code }, update: {},
      create: { code, name_en: en, name_bm: bm, sort_order: o, curriculum: 'KPN' },
    })
  }

  const admin = await prisma.user.findUnique({ where: { email: 'admin@sicomel.test' } })
  const teacher = await prisma.user.findUnique({ where: { email: 'teacher@sicomel.test' } })
  const rama = await prisma.classroom.findUnique({ where: { name: 'Rama-rama' } })
  const lebah = await prisma.classroom.findUnique({ where: { name: 'Lebah Kecil' } })
  const aisyah = await prisma.child.findFirst({ where: { nickname: 'Aisyah' } })
  const adam = await prisma.child.findFirst({ where: { nickname: 'Adam' } })

  // Bank details so the parent payment tab has something to show
  for (const [key, value] of [
    ['bank_name', 'Maybank'], ['bank_holder', 'Taska Si Comel Enterprise'],
    ['bank_account', '5140 1234 5678'], ['duitnow', '012-300 1001'],
  ]) await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })

  // Class activities over the past week
  if ((await prisma.activity.count()) === 0) {
    const plan = [
      [rama, 'Water play and sponge painting', 'Children explored water trays with sponges and cups, then printed patterns on paper.', ['KPN_FIZIKAL', 'KPN_KOGNITIF'], -3, '09:30', '10:15'],
      [rama, 'Story time: Sang Kancil dan Buaya', 'We read the story together and the children acted out the crossing.', ['KPN_BAHASA', 'KPN_SAHSIAH'], -2, '10:00', '10:30'],
      [rama, 'Sorting shapes and colours', 'Sorting circles, squares and triangles into coloured baskets.', ['KPN_KOGNITIF'], -1, '09:45', '10:20'],
      [rama, 'Doa sebelum makan', 'Practising the short prayer before lunch together.', ['KPN_KEROHANIAN'], 0, '11:45', '12:00'],
      [lebah, 'Tummy time and soft music', 'Supervised tummy time on the mat with gentle nursery songs.', ['KPN_FIZIKAL', 'KPN_SOSIOEMOSI'], 0, '09:00', '09:30'],
    ]
    for (const [room, title, desc, doms, off, st, et] of plan) {
      if (!room) continue
      const kids = await prisma.child.findMany({ where: { classroom_id: room.id, deleted_at: null } })
      await prisma.activity.create({
        data: {
          scope: 'CLASS', classroom_id: room.id, date: day(off), title, description: desc,
          start_time: st, end_time: et, created_by: teacher.id,
          domains: { create: doms.map((c) => ({ domain_id: D[c].id })) },
          participants: { create: kids.map((k) => ({ child_id: k.id })) },
        },
      })
    }
    // One individual activity, so the "specific child" path has data
    if (aisyah) await prisma.activity.create({
      data: {
        scope: 'INDIVIDUAL', child_id: aisyah.id, date: day(-1),
        title: 'One-to-one reading with Aisyah',
        description: 'Aisyah named six animals in the picture book without prompting today.',
        created_by: teacher.id,
        domains: { create: [{ domain_id: D.KPN_BAHASA.id }] },
        participants: { create: [{ child_id: aisyah.id, note: 'Very focused for a full ten minutes.' }] },
      },
    })
  }

  // Progress observations
  if ((await prisma.observation.count()) === 0 && aisyah && adam) {
    const rows = [
      [aisyah, 'KPN_BAHASA', 'ACHIEVED', 'Speaks in short sentences and asks questions.', -5],
      [aisyah, 'KPN_FIZIKAL', 'DEVELOPING', 'Climbs steps with one hand held.', -5],
      [aisyah, 'KPN_SOSIOEMOSI', 'ACHIEVED', 'Shares toys and comforts friends who are upset.', -2],
      [aisyah, 'KPN_KOGNITIF', 'DEVELOPING', 'Matches three colours reliably.', -2],
      [aisyah, 'KPN_KEROHANIAN', 'EMERGING', 'Joining in with doa, still learning the words.', -1],
      [adam, 'KPN_FIZIKAL', 'DEVELOPING', 'Rolls over both ways and sits with support.', -4],
      [adam, 'KPN_SOSIOEMOSI', 'ACHIEVED', 'Smiles and babbles in response to carers.', -4],
      [adam, 'KPN_BAHASA', 'EMERGING', 'Babbling with repeated sounds.', -1],
    ]
    for (const [child, code, level, note, off] of rows) {
      await prisma.observation.create({
        data: { child_id: child.id, domain_id: D[code].id, level, note, observed_on: day(off), created_by: teacher.id },
      })
    }
  }

  // Newsletter
  if ((await prisma.announcement.count()) === 0) {
    await prisma.announcement.create({
      data: {
        title: 'Hari Keluarga Si Comel — 10 October',
        body: 'Our family day is on Saturday 10 October, 9am to 12pm at the centre. There will be games, a potluck lunch and a short concert by each class. Please let your class teacher know how many adults are coming so we can plan the food.',
        audience: 'ALL', tone: 'CELEBRATION', is_banner: true, pinned: true, created_by: admin.id,
      },
    })
    await prisma.announcement.create({
      data: {
        title: 'Reminder: label your child’s water bottle',
        body: 'We have a growing collection of unnamed bottles. Please write your child’s name on their bottle and spare clothes.',
        audience: 'ALL', tone: 'INFO', created_by: admin.id,
      },
    })
    if (rama) await prisma.announcement.create({
      data: {
        title: 'Rama-rama: messy play on Thursday',
        body: 'Thursday is messy play day. Please send an extra set of clothes with your child.',
        audience: 'CLASSROOM', classroom_id: rama.id, tone: 'IMPORTANT', created_by: teacher.id,
      },
    })
  }

  // Fee plans + invoices for this month
  if ((await prisma.feePlan.count()) === 0) {
    const plans = [
      ['Baby care (full day)', 'BABY_1', 850], ['Baby care (full day)', 'BABY_2', 800],
      ['Toddler programme', 'TODDLER', 750], ['Playschool programme', 'PLAYSCHOOL', 700],
      ['Tadika programme', 'TADIKA', 650], ['Transit after-school', 'TRANSIT', 450],
    ]
    for (const [name, program, amount] of plans) {
      await prisma.feePlan.create({ data: { name, program, amount, cycle: 'MONTHLY' } })
    }
  }
  if ((await prisma.invoice.count()) === 0) {
    const { generateInvoices } = await import('../server/services/billing.js').catch(() => ({ generateInvoices: null }))
    const now = new Date()
    const children = await prisma.child.findMany({ where: { status: 'ACTIVE', deleted_at: null } })
    const plans = await prisma.feePlan.findMany()
    let n = 0
    for (const c of children) {
      const plan = plans.find((p) => p.program === c.program)
      if (!plan) continue
      n++
      const inv = await prisma.invoice.create({
        data: {
          invoice_no: `SC-INV-${now.getFullYear()}-${String(n).padStart(4, '0')}`,
          child_id: c.id, period_month: now.getMonth() + 1, period_year: now.getFullYear(),
          issued_on: day(-now.getDate() + 1), due_on: day(-now.getDate() + 10),
          subtotal: plan.amount, total: plan.amount,
          status: 'UNPAID', created_by: admin.id,
          items: { create: [{ fee_plan_id: plan.id, label: `${plan.name} — this month`, amount: plan.amount }] },
        },
      })
      // one already-paid and one pending, so both admin and parent views have content
      if (n === 1) {
        await prisma.payment.create({
          data: {
            invoice_id: inv.id, amount: plan.amount, method: 'DUITNOW', reference: 'DN2026091800123',
            paid_at: new Date(), status: 'PENDING', submitted_by: (await prisma.user.findUnique({ where: { email: 'parent@sicomel.test' } })).id,
          },
        })
      }
    }
  }

  console.log('Extra seed complete.')
}
main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
