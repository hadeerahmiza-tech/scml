-- IC numbers are no longer collected, for staff, parents, guardians or authorised
-- pickups. Drop what is on file rather than leaving it unreachable.
ALTER TABLE "User" DROP COLUMN "ic_number";
ALTER TABLE "ChildGuardian" DROP COLUMN "ic_number";
ALTER TABLE "AuthorizedPickup" DROP COLUMN "ic_number";

-- The audit trail kept copies: a profile edit's before/after, and a removed person's
-- snapshot under "user".
UPDATE "AuditLog" SET "before" = ("before" - 'ic_number') #- '{user,ic_number}'
WHERE "before" ? 'ic_number' OR "before" -> 'user' ? 'ic_number';
UPDATE "AuditLog" SET "after" = ("after" - 'ic_number') #- '{user,ic_number}'
WHERE "after" ? 'ic_number' OR "after" -> 'user' ? 'ic_number';
