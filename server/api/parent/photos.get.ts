import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'

/** Only photos this parent's children are actually tagged in. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const ids = kids.map((k) => k!.id)

  const photos = await prisma.activityPhoto.findMany({
    where: { tags: { some: { child_id: { in: ids } } } },
    orderBy: [{ activity: { date: 'desc' } }, { activity_id: 'desc' }, { child_id: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }], take: 120,
    include: { activity: { include: { classroom: true } }, tags: { include: { child: true } }, file: true },
  })
  return photos.map((p) => ({
    id: p.id, file_id: p.file_id, caption: p.caption,
    activity_id: p.activity_id, closeup: p.child_id != null,
    activity: p.activity.title, date: p.activity.date, classroom: p.activity.classroom?.name,
    // Only ever name this parent's own children.
    mine: p.tags.filter((t) => ids.includes(t.child_id)).map((t) => t.child.nickname || t.child.full_name),
  }))
})
