import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope } from '~~/server/utils/centre'
import { auditWhere } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const where: any = {}
  if (q.severity) where.severity = q.severity
  if (q.action) where.action = { contains: String(q.action) }
  if (q.entity) where.entity = String(q.entity)
  if (q.entityId) where.entity_id = Number(q.entityId)
  if (q.actor) where.actor_name = { contains: String(q.actor) }
  if (q.q) where.OR = [
    { entity_label: { contains: String(q.q) } },
    { reason: { contains: String(q.q) } },
    { action: { contains: String(q.q) } },
  ]
  if (!q.includeInfo) where.severity = where.severity || { not: 'INFO' }
  if (q.from || q.to) {
    where.created_at = {}
    if (q.from) where.created_at.gte = new Date(String(q.from))
    if (q.to) { const t = new Date(String(q.to)); t.setHours(23, 59, 59); where.created_at.lte = t }
  }
  // A branch admin reads their own branches' trail only.
  const branch = await auditWhere(await resolveScope(event))
  if (Object.keys(branch).length) where.AND = [branch]
  const rows = await prisma.auditLog.findMany({
    where, orderBy: { id: 'desc' }, take: Math.min(Number(q.limit) || 100, 500),
  })
  const total = await prisma.auditLog.count({ where })
  return {
    total,
    rows: rows.map(r => ({ ...r, id: String(r.id) })),
  }
})
