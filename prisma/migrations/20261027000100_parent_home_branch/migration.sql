-- Every parent now has a home branch (one UserCentre row). Existing parents take the
-- branch of their eldest enrolled child, or of their eldest child at all if none is
-- enrolled. A parent with no child keeps none until an admin or super admin sets one.
INSERT INTO "UserCentre" ("user_id", "centre_id", "is_primary", "created_at")
SELECT DISTINCT ON (u."id") u."id", c."centre_id", true, CURRENT_TIMESTAMP
FROM "User" u
JOIN "ChildGuardian" g ON g."user_id" = u."id"
JOIN "Child" c ON c."id" = g."child_id" AND c."deleted_at" IS NULL
WHERE u."role" = 'PARENT'
  AND NOT EXISTS (SELECT 1 FROM "UserCentre" uc WHERE uc."user_id" = u."id")
ORDER BY u."id", (c."status" = 'ACTIVE') DESC, c."dob" ASC, c."id" ASC;
