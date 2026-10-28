import { requireSuperAdmin } from '~~/server/utils/auth'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { record } from '~~/server/utils/audit'
import { notify, adminsFor, parentsForChild } from '~~/server/services/notify'

/**
 * Super admin only — approve or turn down a request for a child to move branch.
 *
 * Approving moves the child, with their profile, family and health details, into the
 * requested classroom (and back onto the roll, if they had left). It deliberately leaves
 * everything already on the books where it is: invoices, payments, attendance and incidents
 * keep the branch they happened at, so the old branch still collects what it is owed and
 * the family still sees it.
 */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const approve = !!b.approve
  const note = String(b.note || '').trim().slice(0, 500) || null
  if (!id) throw createError({ statusCode: 400, message: 'Request ID is required.' })
  if (!approve && !note) throw createError({ statusCode: 400, message: 'Say why the move is not approved.' })

  const db = allCentres('a transfer moves a child from one branch to another')
  const r = await db.transferRequest.findUnique({
    where: { id },
    include: { child: { include: { classroom: true } }, classroom: true, from_centre: true, to_centre: true },
  })
  if (!r) throw createError({ statusCode: 404, message: 'That request was not found.' })
  if (r.status !== 'PENDING') throw createError({ statusCode: 409, message: 'That request has already been decided.' })
  if (approve && (!r.classroom.is_active || r.classroom.centre_id !== r.to_centre_id))
    throw createError({ statusCode: 400, message: 'That classroom is no longer open. Turn this request down and ask for a new one.' })

  const decided = { decided_by: actor.id, decided_at: new Date(), decision_note: note }
  await db.$transaction(async (tx) => {
    // Claimed, so two super admins acting at once cannot both decide it.
    const claimed = await tx.transferRequest.updateMany({
      where: { id, status: 'PENDING' }, data: { status: approve ? 'APPROVED' : 'REJECTED', ...decided },
    })
    if (!claimed.count) throw createError({ statusCode: 409, message: 'That request has already been decided.' })
    if (approve)
      await tx.child.update({
        where: { id: r.child_id },
        data: {
          centre_id: r.to_centre_id, classroom_id: r.classroom_id, program: r.classroom.program,
          status: 'ACTIVE', deleted_at: null,
        },
      })
  })

  const child = r.child.full_name
  if (approve) {
    await record(event, {
      action: 'CHILD_TRANSFERRED', severity: 'WARNING', entity: 'Child', entityId: r.child_id, entityLabel: child,
      centreId: r.to_centre_id, reason: note ?? `Transfer request #${id}`,
      before: { branch: r.from_centre.name, classroom: r.child.classroom?.name ?? null, active: !r.child.deleted_at },
      after: { branch: r.to_centre.name, classroom: r.classroom.name, active: true },
    })
    await notify((await adminsFor([r.from_centre_id, r.to_centre_id])).concat(r.requested_by ?? []).filter((u) => u !== actor.id), {
      title: `Transfer approved — ${child}`,
      body: `${r.from_centre.name} → ${r.to_centre.name} (${r.classroom.name}) · invoices and payments stay with ${r.from_centre.name}`,
      link: '/admin/children', kind: 'INFO', entity: 'Child', entityId: r.child_id,
    })
    await notify(await parentsForChild(r.child_id), {
      title: `${r.child.nickname || child} has moved to ${r.to_centre.name}`,
      body: `Classroom: ${r.classroom.name}`,
      link: '/parent', kind: 'INFO', entity: 'Child', entityId: r.child_id,
    })
  } else {
    await record(event, {
      action: 'TRANSFER_REJECTED', entity: 'Child', entityId: r.child_id, entityLabel: child,
      centreId: r.to_centre_id, reason: note,
      after: { from: r.from_centre.name, to: r.to_centre.name },
    })
    if (r.requested_by && r.requested_by !== actor.id)
      await notify([r.requested_by], {
        title: `Transfer not approved — ${child}`,
        body: note ?? undefined,
        link: '/admin/approvals', kind: 'INFO', entity: 'Child', entityId: r.child_id,
      })
  }
  return { ok: true, status: approve ? 'APPROVED' : 'REJECTED' }
})
