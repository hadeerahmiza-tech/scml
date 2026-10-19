-- Multi-centre foundation.
--
-- Every existing row belongs to the one branch the system has been running as, so each
-- centre_id lands in three steps: add it nullable, backfill it, then make it required.
-- Adding it NOT NULL in one step — which is what `prisma migrate dev` generates — would
-- fail outright on a table that already has rows.
--
-- Written to suit a fresh database too: on an empty one the backfills are no-ops and the
-- branches are still created, so preview deploys and CI work.

-- ---------------------------------------------------------------- new tables

CREATE TABLE "Centre" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Centre_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserCentre" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "centre_id" INTEGER NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCentre_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CentreSetting" (
    "id" SERIAL NOT NULL,
    "centre_id" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,

    CONSTRAINT "CentreSetting_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Centre_name_key" ON "Centre"("name");
CREATE UNIQUE INDEX "Centre_code_key" ON "Centre"("code");
CREATE INDEX "UserCentre_centre_id_idx" ON "UserCentre"("centre_id");
CREATE UNIQUE INDEX "UserCentre_user_id_centre_id_key" ON "UserCentre"("user_id", "centre_id");
CREATE UNIQUE INDEX "CentreSetting_centre_id_key_key" ON "CentreSetting"("centre_id", "key");

ALTER TABLE "UserCentre" ADD CONSTRAINT "UserCentre_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserCentre" ADD CONSTRAINT "UserCentre_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CentreSetting" ADD CONSTRAINT "CentreSetting_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------- the branches
-- Everything that exists today belongs to the first branch. The second is created
-- inactive: it must not take enrolments until branch isolation has been verified.
-- Both names are editable afterwards; the code is not, once it has prefixed an invoice.

INSERT INTO "Centre" ("name", "code", "updated_at") VALUES
  ('Wisma Tani (KPKM)',         'KPKM', CURRENT_TIMESTAMP),
  ('Perbadanan Putrajaya (PPj)', 'PPJ',  CURRENT_TIMESTAMP);

UPDATE "Centre" SET "is_active" = false WHERE "code" = 'PPJ';

-- --------------------------------------------------------------- super admins
-- hadeerahmiza@gmail.com must always hold this role; the application also refuses to
-- demote it. Promoting by email leaves an account that does not exist untouched.

UPDATE "User" SET "role" = 'SUPER_ADMIN'
WHERE "email" IN ('hadeerahmiza@gmail.com', 'bukhori@sicomel.com')
  AND "role" <> 'PARENT';

-- Stop rather than complete with nobody able to manage branches, publish group-wide or
-- approve a destructive removal. Only fires on a database that HAS staff and matched
-- none of them — an empty database (fresh deploy, CI, preview) is left alone.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "User" WHERE "role" <> 'PARENT' AND "deleted_at" IS NULL)
     AND NOT EXISTS (SELECT 1 FROM "User" WHERE "role" = 'SUPER_ADMIN') THEN
    RAISE EXCEPTION
      'No account matched the super admin list, so this database would be left with no '
      'super admin. Correct the emails in this migration to match real accounts and retry.';
  END IF;
END $$;

-- Staff memberships. A super admin reaches every branch regardless, but still gets a
-- row so the console has somewhere to land them at sign-in.
INSERT INTO "UserCentre" ("user_id", "centre_id", "is_primary")
SELECT u."id", (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM'), true
FROM "User" u
WHERE u."role" IN ('SUPER_ADMIN', 'ADMIN', 'TEACHER') AND u."deleted_at" IS NULL;

-- ------------------------------------------- centre_id: add, backfill, require

ALTER TABLE "Classroom"   ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Child"       ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Attendance"  ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Invoice"     ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "FeePlan"     ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Device"      ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "ImportBatch" ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Incident"    ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "Activity"    ADD COLUMN "centre_id" INTEGER;
ALTER TABLE "AuditLog"    ADD COLUMN "centre_id" INTEGER;

UPDATE "Classroom"   SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "Child"       SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "Attendance"  SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "Invoice"     SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "FeePlan"     SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "Device"      SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "ImportBatch" SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
UPDATE "Incident"    SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
-- An activity usually hangs off a classroom, but classroom_id is nullable, so it cannot
-- be derived in every case and carries its own branch instead.
UPDATE "Activity"    SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');
-- AuditLog stays nullable: a super admin acting on the group as a whole, say creating a
-- branch, belongs to no single one. Existing entries all happened at this branch.
UPDATE "AuditLog"    SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM');

ALTER TABLE "Classroom"   ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Child"       ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Attendance"  ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Invoice"     ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "FeePlan"     ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Device"      ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "ImportBatch" ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Incident"    ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Activity"    ALTER COLUMN "centre_id" SET NOT NULL;

CREATE INDEX "Classroom_centre_id_idx"   ON "Classroom"("centre_id");
CREATE INDEX "Child_centre_id_idx"       ON "Child"("centre_id");
CREATE INDEX "Attendance_centre_id_idx"  ON "Attendance"("centre_id");
CREATE INDEX "Invoice_centre_id_idx"     ON "Invoice"("centre_id");
CREATE INDEX "FeePlan_centre_id_idx"     ON "FeePlan"("centre_id");
CREATE INDEX "Device_centre_id_idx"      ON "Device"("centre_id");
CREATE INDEX "ImportBatch_centre_id_idx" ON "ImportBatch"("centre_id");
CREATE INDEX "Incident_centre_id_idx"    ON "Incident"("centre_id");
CREATE INDEX "Activity_centre_id_idx"    ON "Activity"("centre_id");
CREATE INDEX "AuditLog_centre_id_created_at_idx" ON "AuditLog"("centre_id", "created_at");

ALTER TABLE "Classroom"   ADD CONSTRAINT "Classroom_centre_id_fkey"   FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Child"       ADD CONSTRAINT "Child_centre_id_fkey"       FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Attendance"  ADD CONSTRAINT "Attendance_centre_id_fkey"  FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice"     ADD CONSTRAINT "Invoice_centre_id_fkey"     FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeePlan"     ADD CONSTRAINT "FeePlan_centre_id_fkey"     FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Device"      ADD CONSTRAINT "Device_centre_id_fkey"      FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Incident"    ADD CONSTRAINT "Incident_centre_id_fkey"    FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Activity"    ADD CONSTRAINT "Activity_centre_id_fkey"    FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog"    ADD CONSTRAINT "AuditLog_centre_id_fkey"    FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ------------------------------------- a classroom name is unique within its branch
-- Two branches may both have a "Rama-rama"; one branch may not have two.

DROP INDEX "Classroom_name_key";
CREATE UNIQUE INDEX "Classroom_centre_id_name_key" ON "Classroom"("centre_id", "name");

-- -------------------------------------------------- a newsletter targets branches
-- A set, not a column: a super admin may publish to the group, to one branch or to
-- several. is_group_wide is kept explicit rather than inferred from an empty set, so
-- "everyone" cannot be the accidental result of a failed insert.

ALTER TABLE "Announcement" ADD COLUMN "is_group_wide" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AnnouncementCentre" (
    "id" SERIAL NOT NULL,
    "announcement_id" INTEGER NOT NULL,
    "centre_id" INTEGER NOT NULL,

    CONSTRAINT "AnnouncementCentre_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnnouncementCentre_announcement_id_centre_id_key" ON "AnnouncementCentre"("announcement_id", "centre_id");
CREATE INDEX "AnnouncementCentre_centre_id_idx" ON "AnnouncementCentre"("centre_id");

ALTER TABLE "AnnouncementCentre" ADD CONSTRAINT "AnnouncementCentre_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementCentre" ADD CONSTRAINT "AnnouncementCentre_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Everything written so far was written at the first branch, so it targets that branch
-- rather than the group — a past newsletter should not surface at a branch that did not
-- exist when it was sent.
INSERT INTO "AnnouncementCentre" ("announcement_id", "centre_id")
SELECT a."id", (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM') FROM "Announcement" a;

-- ------------------------------------------------------- settings, split in two
-- Only what a branch genuinely answers for itself moves: each centre collects into its
-- own bank account. Fever threshold, attendance mode and photo consent are policy for
-- the whole group and stay in Setting.

-- Only the branch that already exists inherits the current account details. A new branch
-- is deliberately left with none: collecting into another branch's account would be worse
-- than an empty field the billing screen can refuse to issue against.
INSERT INTO "CentreSetting" ("centre_id", "key", "value")
SELECT (SELECT "id" FROM "Centre" WHERE "code" = 'KPKM'), s."key", s."value"
FROM "Setting" s
WHERE s."key" IN ('bank_name', 'bank_holder', 'bank_account', 'duitnow');

DELETE FROM "Setting"
WHERE "key" IN ('bank_name', 'bank_holder', 'bank_account', 'duitnow');

-- The group name is what the login page shows, before anyone has signed in and so before
-- a branch is known. Renamed rather than replaced, so a name already set here survives;
-- the branch's own name now lives on Centre.name.
UPDATE "Setting" SET "key" = 'group_name' WHERE "key" = 'centre_name';

INSERT INTO "Setting" ("key", "value") VALUES ('group_name', '"Taska Si Comel"'::jsonb)
ON CONFLICT ("key") DO NOTHING;
