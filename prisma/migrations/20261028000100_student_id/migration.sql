-- A child is identified by a student ID the system gives out — the year they were
-- registered and a running number, e.g. 20260001 — instead of their MyKid, which is no
-- longer collected.
ALTER TABLE "Child" ADD COLUMN "student_id" TEXT;

-- Existing children are numbered in the order they were registered, within each year
-- (Malaysia time).
UPDATE "Child" c SET "student_id" = n.sid
FROM (
  SELECT id,
         to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY')
           || lpad(row_number() OVER (
                PARTITION BY to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY')
                ORDER BY created_at, id)::text, 4, '0') AS sid
  FROM "Child"
) n
WHERE n.id = c.id;

ALTER TABLE "Child" ALTER COLUMN "student_id" SET NOT NULL;
CREATE UNIQUE INDEX "Child_student_id_key" ON "Child"("student_id");

DROP INDEX "Child_mykid_no_key";
ALTER TABLE "Child" DROP COLUMN "mykid_no";

-- The last number given out each year, so a new child carries on from the backfill and
-- an ID is never given out twice.
CREATE TABLE "StudentIdCounter" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,
    CONSTRAINT "StudentIdCounter_pkey" PRIMARY KEY ("year")
);
INSERT INTO "StudentIdCounter" ("year", "last")
SELECT left("student_id", 4)::int, max(substring("student_id" from 5)::int)
FROM "Child" GROUP BY left("student_id", 4);

-- A branch admin's request for a child from another branch to join theirs.
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TABLE "TransferRequest" (
    "id" SERIAL NOT NULL,
    "child_id" INTEGER NOT NULL,
    "from_centre_id" INTEGER NOT NULL,
    "to_centre_id" INTEGER NOT NULL,
    "classroom_id" INTEGER NOT NULL,
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "requested_by" INTEGER,
    "decided_by" INTEGER,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TransferRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TransferRequest_status_idx" ON "TransferRequest"("status");
CREATE INDEX "TransferRequest_child_id_idx" ON "TransferRequest"("child_id");
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_from_centre_id_fkey" FOREIGN KEY ("from_centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_to_centre_id_fkey" FOREIGN KEY ("to_centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Copies of MyKid (and of the IC numbers dropped in the previous migration) kept by the
-- audit trail and by past import batches.
UPDATE "AuditLog" SET "before" = ("before" - 'mykid_no') #- '{child,mykid_no}'
WHERE "before" ? 'mykid_no' OR "before" -> 'child' ? 'mykid_no';
UPDATE "AuditLog" SET "after" = ("after" - 'mykid_no') #- '{child,mykid_no}'
WHERE "after" ? 'mykid_no' OR "after" -> 'child' ? 'mykid_no';

UPDATE "ImportRow" SET
  "parsed" = "parsed" - 'mykid_no' - 'ic_number' - 'guardian1_ic' - 'guardian2_ic',
  "before" = "before" - 'mykid_no' - 'ic_number'
WHERE "parsed" IS NOT NULL OR "before" IS NOT NULL;
-- The raw cells are keyed by the sheet's own headers, spelled however the office typed them.
UPDATE "ImportRow" SET "raw" = COALESCE((
  SELECT jsonb_object_agg(k, v) FROM jsonb_each("raw") AS e(k, v)
  WHERE regexp_replace(lower(k), '[^a-z0-9]', '', 'g')
        NOT IN ('mykid', 'mykidno', 'ic', 'id', 'icnumber', 'guardian1ic', 'guardian2ic')
), '{}'::jsonb)
WHERE jsonb_typeof("raw") = 'object';
