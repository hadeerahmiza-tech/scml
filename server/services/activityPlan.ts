import { prisma } from '../utils/prisma'
import { myClassroomIds, activitiesOfRooms, assertMyClassroom } from '../utils/scope'

/**
 * The teacher's RPA (Rancangan Pelaksanaan Aktiviti). Staff only: no parent endpoint reads
 * ActivityPlan, and parents' activity feed names its own fields.
 *
 * Written either way round:
 *  - after: from an activity already recorded (the RPA button on the activity), or
 *  - ahead: on its own, for a class and a day, with its own title and learning areas. When
 *    the activity is recorded from it, it is attached, and from then on the activity's day,
 *    title, learning areas and children are the ones shown.
 */

/** The parts a teacher writes, with how long each may be. */
export const PLAN_FIELDS = {
  age_group: 120,
  theme: 200,
  prior_knowledge: 4000,
  objectives: 4000,
  materials: 4000,
  space: 1000,
  steps: 8000,
  observation_notes: 4000,
  reflection: 4000,
} as const
export type PlanField = keyof typeof PLAN_FIELDS

const brand = { select: { id: true, name: true, brand_color: true, logo_file_id: true } } as const
const activityInclude = {
  classroom: true, child: true, plan: true,
  domains: { include: { domain: true } },
  _count: { select: { participants: true } },
  centre: brand,
} as const

/**
 * An activity this staff member may see — a teacher only their own classrooms', an admin
 * any at their branches (the client narrows Activity by branch) — or 404.
 */
export async function activityForStaff(actor: { id: number; role: string }, id: number) {
  const activity = await prisma.activity.findFirst({
    where: { id, deleted_at: null, AND: [activitiesOfRooms(await myClassroomIds(actor))] },
    include: activityInclude,
  })
  if (!activity) throw createError({ statusCode: 404, message: 'That activity was not found.' })
  return activity
}
type ActivityFull = Awaited<ReturnType<typeof activityForStaff>>

/**
 * An RPA this staff member may see, with its activity when it has one. One attached to an
 * activity follows the activity's rules; one written ahead belongs to its class: a teacher
 * of that class, or an admin at its branch.
 */
export async function planForStaff(actor: { id: number; role: string }, planId: number) {
  const plan = await prisma.activityPlan.findUnique({
    where: { id: planId }, include: { classroom: true, centre: brand },
  })
  if (!plan) throw createError({ statusCode: 404, message: 'That RPA was not found.' })
  if (plan.activity_id) return { plan, activity: await activityForStaff(actor, plan.activity_id) }
  const mine = await myClassroomIds(actor)
  if (mine && !(plan.classroom_id && mine.includes(plan.classroom_id)))
    throw createError({ statusCode: 404, message: 'That RPA was not found.' })
  return { plan, activity: null as ActivityFull | null }
}

/** The RPA as the screens read it: the heading facts, then what the teacher wrote. */
export async function rpaView(plan: any | null, activity: ActivityFull | null) {
  let heading
  if (activity) {
    heading = {
      id: activity.id, title: activity.title, date: activity.date,
      classroom: activity.classroom?.name ?? null, classroom_id: activity.classroom_id,
      child: activity.child?.full_name ?? null, children: activity._count.participants,
      domains: activity.domains.map((d) => ({ id: d.domain.id, en: d.domain.name_en, bm: d.domain.name_bm })),
      centre: { name: activity.centre.name, color: activity.centre.brand_color, logo_file_id: activity.centre.logo_file_id },
    }
  } else {
    const domains = plan.domain_ids?.length
      ? await prisma.learningDomain.findMany({ where: { id: { in: plan.domain_ids } }, orderBy: { sort_order: 'asc' } })
      : []
    heading = {
      id: null, title: plan.title, date: plan.date,
      classroom: plan.classroom?.name ?? null, classroom_id: plan.classroom_id,
      child: null, children: null,
      domains: domains.map((d) => ({ id: d.id, en: d.name_en, bm: d.name_bm })),
      centre: { name: plan.centre.name, color: plan.centre.brand_color, logo_file_id: plan.centre.logo_file_id },
    }
  }
  const ids = [plan?.updated_by, plan?.reviewed_by].filter(Boolean) as number[]
  const names = new Map(
    (await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, full_name: true } }))
      .map((u) => [u.id, u.full_name]),
  )
  return {
    activity: heading,
    linked: !!activity,
    plan: plan ? {
      id: plan.id, activity_id: plan.activity_id,
      ...Object.fromEntries(Object.keys(PLAN_FIELDS).map((k) => [k, plan[k] ?? ''])),
      updated_at: plan.updated_at,
      updated_by: plan.updated_by ? names.get(plan.updated_by) ?? null : null,
      reviewed_at: plan.reviewed_at,
      reviewed_by: plan.reviewed_by ? names.get(plan.reviewed_by) ?? null : null,
    } : null,
  }
}

/** The teacher's parts from a request body: only those sent, trimmed, empty as null. */
export function planFieldsFrom(b: any) {
  const data: Partial<Record<PlanField, string | null>> = {}
  for (const [key, max] of Object.entries(PLAN_FIELDS) as [PlanField, number][]) {
    if (!(key in (b || {}))) continue
    const v = String(b[key] ?? '').replace(/\r\n/g, '\n').trim()
    if (v.length > max) throw createError({ statusCode: 400, message: `That is too long. Keep each part under ${max} characters.` })
    data[key] = v || null
  }
  return data
}

/**
 * The class, day, title and learning areas of an RPA written ahead, checked: a teacher
 * plans only for their own classes, and the branch follows the class.
 */
export async function aheadHeadingFrom(actor: { id: number; role: string }, b: any) {
  const title = String(b?.title ?? '').trim().slice(0, 200)
  if (!title) throw createError({ statusCode: 400, message: 'Give the activity a title.' })
  const day = new Date(String(b?.date ?? '').slice(0, 10))
  if (!b?.date || Number.isNaN(day.getTime())) throw createError({ statusCode: 400, message: 'Choose the day of the activity.' })
  const classroomId = Number(b?.classroomId)
  if (!classroomId) throw createError({ statusCode: 400, message: 'Choose a classroom.' })
  await assertMyClassroom(actor, classroomId)
  // Scoped: a classroom at another branch is not found.
  const room = await prisma.classroom.findUnique({ where: { id: classroomId }, select: { id: true, centre_id: true } })
  if (!room) throw createError({ statusCode: 404, message: 'That classroom was not found.' })
  const domainIds = [...new Set((Array.isArray(b?.domainIds) ? b.domainIds : []).map(Number).filter(Boolean))] as number[]
  if (domainIds.length && (await prisma.learningDomain.count({ where: { id: { in: domainIds } } })) !== domainIds.length)
    throw createError({ statusCode: 400, message: 'One of those learning areas was not found.' })
  return { title, date: day, classroom_id: room.id, centre_id: room.centre_id, domain_ids: domainIds }
}

/** Whether saving `data` over `before` changes anything. */
export function changes(before: any, data: Record<string, any>) {
  return !before || Object.entries(data).some(([k, v]) => JSON.stringify(before[k] ?? null) !== JSON.stringify(v ?? null))
}
