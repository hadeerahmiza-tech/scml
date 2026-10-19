import { PrismaClient } from '@prisma/client'

/**
 * The raw client, with no branch filter applied.
 *
 * Almost nothing should import this. `server/utils/prisma.ts` wraps it in the extension
 * that confines every query to the branches the current request may see, and that wrapper
 * is what the rest of the app uses. Reach for this only where there is genuinely no single
 * branch to answer for, and say why in the `reason` argument so `grep allCentres` lists
 * every such place.
 *
 * A super admin is NOT a reason to come here: their scope is `{ kind: 'all' }` on the
 * ordinary path, so they travel through the same code as everyone else.
 */
const g = globalThis as unknown as { prismaRaw?: PrismaClient }
export const rawPrisma = g.prismaRaw ?? new PrismaClient()
if (process.env.NODE_ENV !== 'production') g.prismaRaw = rawPrisma

/** Deliberately cross-branch. The reason is required so this cannot be a silent default. */
export function allCentres(reason: string) {
  if (!reason || !reason.trim())
    throw new Error('allCentres() needs a reason describing why this query crosses branches.')
  return rawPrisma
}
