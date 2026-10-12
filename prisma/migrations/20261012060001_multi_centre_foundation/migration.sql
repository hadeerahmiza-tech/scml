-- Multi-centre foundation.
--
-- Every existing row belongs to the one branch the system has been running as, so each
-- centre_id lands in three steps: add it nullable, backfill it, then make it required.
-- Adding it NOT NULL in one step — which is what `prisma migrate dev` generates — would
-- fail outright on a table that already has rows.
--
-- Written to suit a fresh database too: on an empty one the backfills are no-ops and the
-- branch is created from the default name, so preview deploys and CI still work.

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

-- ------------------------------------------------- the branch that already exists
-- Named from the current centre_name so nothing appears to change on screen. The group
-- is now "Taska Si Comel" and a branch is normally named for where it is, so this one
-- wants renaming to its town once the branch screen exists.

INSERT INTO "Centre" ("name", "code", "updated_at")
SELECT COALESCE((SELECT "value" #>> '{}' FROM "Setting" WHERE "key" = 'centre_name'), 'Taska Si Comel'),
       'MAIN',
       CURRENT_TIMESTAMP;

-- --------------------------------------------------------------- super admins
-- hadeerahmiza@gmail.com must always hold this role; the application also refuses to
-- demote it. Promoting by email leaves an account that does not exist untouched.

UPDATE "User" SET "role" = 'SUPER_ADMIN'
WHERE "email" IN ('hadeerahmiza@gmail.com', 'bukhori@sicomel.com')
  AND "role" <> 'PARENT';

-- Staff memberships. A super admin reaches every branch regardless, but still gets a
-- row so the console has somewhere to land them at sign-in.
INSERT INTO "UserCentre" ("user_id", "centre_id", "is_primary")
SELECT u."id", (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN'), true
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
ALTER TABLE "AuditLog"    ADD COLUMN "centre_id" INTEGER;

UPDATE "Classroom"   SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "Child"       SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "Attendance"  SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "Invoice"     SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "FeePlan"     SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "Device"      SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "ImportBatch" SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
UPDATE "Incident"    SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');
-- AuditLog stays nullable: a super admin acting on the group as a whole, say creating a
-- branch, belongs to no single one. Existing entries all happened at this branch.
UPDATE "AuditLog"    SET "centre_id" = (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN');

ALTER TABLE "Classroom"   ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Child"       ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Attendance"  ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Invoice"     ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "FeePlan"     ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Device"      ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "ImportBatch" ALTER COLUMN "centre_id" SET NOT NULL;
ALTER TABLE "Incident"    ALTER COLUMN "centre_id" SET NOT NULL;

CREATE INDEX "Classroom_centre_id_idx"   ON "Classroom"("centre_id");
CREATE INDEX "Child_centre_id_idx"       ON "Child"("centre_id");
CREATE INDEX "Attendance_centre_id_idx"  ON "Attendance"("centre_id");
CREATE INDEX "Invoice_centre_id_idx"     ON "Invoice"("centre_id");
CREATE INDEX "FeePlan_centre_id_idx"     ON "FeePlan"("centre_id");
CREATE INDEX "Device_centre_id_idx"      ON "Device"("centre_id");
CREATE INDEX "ImportBatch_centre_id_idx" ON "ImportBatch"("centre_id");
CREATE INDEX "Incident_centre_id_idx"    ON "Incident"("centre_id");
CREATE INDEX "AuditLog_centre_id_created_at_idx" ON "AuditLog"("centre_id", "created_at");

ALTER TABLE "Classroom"   ADD CONSTRAINT "Classroom_centre_id_fkey"   FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Child"       ADD CONSTRAINT "Child_centre_id_fkey"       FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Attendance"  ADD CONSTRAINT "Attendance_centre_id_fkey"  FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice"     ADD CONSTRAINT "Invoice_centre_id_fkey"     FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeePlan"     ADD CONSTRAINT "FeePlan_centre_id_fkey"     FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Device"      ADD CONSTRAINT "Device_centre_id_fkey"      FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Incident"    ADD CONSTRAINT "Incident_centre_id_fkey"    FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog"    ADD CONSTRAINT "AuditLog_centre_id_fkey"    FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ------------------------------------- a classroom name is unique within its branch
-- Two branches may both have a "Rama-rama"; one branch may not have two.

DROP INDEX "Classroom_name_key";
CREATE UNIQUE INDEX "Classroom_centre_id_name_key" ON "Classroom"("centre_id", "name");

-- ------------------------------------------------------- settings, split in two
-- Anything a branch answers for itself moves to CentreSetting. What is left in Setting
-- is group-wide: the brand on the login page, which has to be readable before anyone
-- has signed in and so cannot belong to a branch, and the audit retention policy.

INSERT INTO "CentreSetting" ("centre_id", "key", "value")
SELECT (SELECT "id" FROM "Centre" WHERE "code" = 'MAIN'), s."key", s."value"
FROM "Setting" s
WHERE s."key" IN ('centre_name', 'fever_threshold', 'attendance_mode', 'photos_enabled',
                  'bank_name', 'bank_holder', 'bank_account', 'duitnow');

DELETE FROM "Setting"
WHERE "key" IN ('centre_name', 'fever_threshold', 'attendance_mode', 'photos_enabled',
                'bank_name', 'bank_holder', 'bank_account', 'duitnow');

INSERT INTO "Setting" ("key", "value") VALUES ('group_name', '"Taska Si Comel"'::jsonb)
ON CONFLICT ("key") DO NOTHING;
