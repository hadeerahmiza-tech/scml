import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope } from '~~/server/utils/centre'

/**
 * The branches this person can act in. A super admin sees every one, including closed
 * ones; an admin sees only those they cover.
 *
 * `Centre` is the branch table itself and so is not branch-scoped — the filter is here.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const scope = await resolveScope(event)

  const centres = await prisma.centre.findMany({
    where: scope.kind === 'all' ? {} : { id: { in: scope.ids } },
    orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { children: true, classrooms: true, staff: true } },
    },
  })

  // The code prefixes invoice numbers, so once it has done so it must not change or past
  // numbers stop being traceable. Tell the UI which ones are settled.
  const billed = await prisma.invoice.groupBy({
    by: ['centre_id'],
    _count: { _all: true },
    ...(scope.kind === 'all' ? {} : { where: { centre_id: { in: scope.ids } } }),
  })
  const invoiced = new Map(billed.map((b) => [b.centre_id, b._count._all]))

  return centres.map((c) => ({
    id: c.id, name: c.name, code: c.code, address: c.address, phone: c.phone,
    logo_file_id: c.logo_file_id, brand_color: c.brand_color,
    is_active: c.is_active,
    children: c._count.children, classrooms: c._count.classrooms, staff: c._count.staff,
    invoices: invoiced.get(c.id) ?? 0,
    code_locked: (invoiced.get(c.id) ?? 0) > 0,
  }))
})
