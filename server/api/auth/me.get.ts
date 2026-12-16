import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { brandFor } from '~~/server/utils/brand'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  // Read the flag live, so changing the password clears the prompt without re-login.
  const [u, brand] = await Promise.all([
    prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        must_change_pw: true, language: true,
        // Being a parent is a guardianship, not a role: a teacher with their own child at
        // the centre may open the parent area. The client router needs to know.
        _count: { select: { guardianships: true } },
      },
    }),
    brandFor(actor),
  ])
  return {
    ...actor,
    // A card session opens only Check-in, so it is never sent to change the password.
    must_change_pw: actor.kiosk ? false : (u?.must_change_pw ?? false),
    language: u?.language ?? null,
    has_children: (u?._count.guardianships ?? 0) > 0,
    brand,
  }
})
