import { allCentres } from '../utils/prisma.unscoped'
import { malaysiaToday } from '../../utils/date'

/**
 * A child's student ID: the year they were registered and a running number, e.g. 20260001.
 *
 * It replaces MyKid as the way a child is told apart, and it goes with them when they move
 * branch — the new branch asks for them by it. So it is unique across the whole group, and
 * the number comes from one counter per year rather than from the children on file: an ID
 * is never given out twice, even after the child who had it is erased.
 */
export async function nextStudentId(): Promise<string> {
  const year = Number(malaysiaToday().slice(0, 4))
  const db = allCentres('student IDs run across every branch')
  // One statement, so two registrations at the same moment get two different numbers.
  const [{ last }] = await db.$queryRaw<{ last: number }[]>`
    INSERT INTO "StudentIdCounter" ("year", "last") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "last" = "StudentIdCounter"."last" + 1
    RETURNING "last"`
  return `${year}${String(last).padStart(4, '0')}`
}

/**
 * Children already on file with this full name and date of birth, at any branch — the
 * check that stops one child being registered twice now that there is no MyKid to match.
 * Names are compared ignoring case and repeated spaces.
 */
export async function sameChild(fullName: string, dob: Date) {
  const name = String(fullName || '').trim().replace(/\s+/g, ' ')
  if (!name || Number.isNaN(dob.getTime())) return []
  return allCentres('one child must not be registered twice, at any branch').child.findMany({
    where: { full_name: { equals: name, mode: 'insensitive' }, dob },
    select: {
      id: true, student_id: true, full_name: true, nickname: true, centre_id: true,
      status: true, deleted_at: true, centre: { select: { name: true } },
    },
    orderBy: { id: 'asc' },
  })
}
