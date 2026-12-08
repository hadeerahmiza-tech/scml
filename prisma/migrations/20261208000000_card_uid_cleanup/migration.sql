-- Card numbers in the form a reader sends: upper-case hex, no separators.
-- Typed or imported ones such as "04:a1:b2:c3" never matched a tap before this.
-- A number is left as it is when it is not a card number after cleaning, or when cleaning
-- would make it the same as another record's card (the unique index would refuse it);
-- those need fixing by hand on the person's record.

WITH n AS (
  SELECT "id", UPPER(regexp_replace("nfc_uid", '[[:space:]:-]', '', 'g')) AS clean
  FROM "Child" WHERE "nfc_uid" IS NOT NULL
)
UPDATE "Child" AS t SET "nfc_uid" = n.clean
FROM n
WHERE t."id" = n."id"
  AND t."nfc_uid" <> n.clean
  AND n.clean ~ '^[0-9A-F]{4,20}$'
  AND (SELECT count(*) FROM n AS n2 WHERE n2.clean = n.clean) = 1;

WITH n AS (
  SELECT "id", UPPER(regexp_replace("nfc_uid", '[[:space:]:-]', '', 'g')) AS clean
  FROM "User" WHERE "nfc_uid" IS NOT NULL
)
UPDATE "User" AS t SET "nfc_uid" = n.clean
FROM n
WHERE t."id" = n."id"
  AND t."nfc_uid" <> n.clean
  AND n.clean ~ '^[0-9A-F]{4,20}$'
  AND (SELECT count(*) FROM n AS n2 WHERE n2.clean = n.clean) = 1;

WITH n AS (
  SELECT "id", UPPER(regexp_replace("nfc_uid", '[[:space:]:-]', '', 'g')) AS clean
  FROM "ChildGuardian" WHERE "nfc_uid" IS NOT NULL
)
UPDATE "ChildGuardian" AS t SET "nfc_uid" = n.clean
FROM n
WHERE t."id" = n."id"
  AND t."nfc_uid" <> n.clean
  AND n.clean ~ '^[0-9A-F]{4,20}$'
  AND (SELECT count(*) FROM n AS n2 WHERE n2.clean = n.clean) = 1;

WITH n AS (
  SELECT "id", UPPER(regexp_replace("nfc_uid", '[[:space:]:-]', '', 'g')) AS clean
  FROM "AuthorizedPickup" WHERE "nfc_uid" IS NOT NULL
)
UPDATE "AuthorizedPickup" AS t SET "nfc_uid" = n.clean
FROM n
WHERE t."id" = n."id"
  AND t."nfc_uid" <> n.clean
  AND n.clean ~ '^[0-9A-F]{4,20}$'
  AND (SELECT count(*) FROM n AS n2 WHERE n2.clean = n.clean) = 1;
