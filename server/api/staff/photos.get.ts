import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, centreWhere } from '~~/server/utils/centre'
import { myClassroomIds, activitiesOfRooms } from '~~/server/utils/scope'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const activityId = Number(getQuery(event).activityId)
  const scope = await resolveScope(event)
  const photos = await prisma.activityPhoto.findMany({
    where: {
      ...(activityId ? { activity_id: activityId } : {}),
      // A teacher sees their own classrooms' photos.
      activity: { ...centreWhere(scope), ...activitiesOfRooms(await myClassroomIds(actor)) },
    },
    orderBy: { id: 'desc' }, take: 120,
    include: { activity: true, tags: { include: { child: true } } },
  })
  return photos.map((p) => ({
    id: p.id, file_id: p.file_id, activity: p.activity.title, date: p.activity.date,
    tags: p.tags.map((t) => t.child.nickname || t.child.full_name),
  }))
})
