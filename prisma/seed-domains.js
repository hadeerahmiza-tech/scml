/**
 * The six Kurikulum PERMATA Negara learning domains.
 * Safe to run against production: it seeds reference data only — no children,
 * no demo accounts. Idempotent, so running it twice changes nothing.
 */
import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const DOMAINS = [
  ['KPN_FIZIKAL',     'Physical & aesthetic development', 'Perkembangan Fizikal dan Estetika', 1],
  ['KPN_BAHASA',      'Language & communication',         'Bahasa dan Komunikasi',            2],
  ['KPN_KOGNITIF',    'Cognitive development',            'Perkembangan Kognitif',            3],
  ['KPN_SOSIOEMOSI',  'Social & emotional',               'Sosioemosi',                       4],
  ['KPN_KEROHANIAN',  'Spiritual & moral',                'Kerohanian dan Moral',             5],
  ['KPN_SAHSIAH',     'Personality & identity',           'Sahsiah dan Jati Diri',            6],
]

for (const [code, name_en, name_bm, sort_order] of DOMAINS) {
  await prisma.learningDomain.upsert({
    where: { code },
    update: { name_en, name_bm, sort_order },
    create: { code, name_en, name_bm, sort_order, curriculum: 'KPN' },
  })
}

const count = await prisma.learningDomain.count()
console.log(`Learning domains ready: ${count}`)
await prisma.$disconnect()
