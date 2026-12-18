-- An RPA can be written ahead of the activity: it carries its own branch, class, date,
-- title and learning areas, and is attached to the activity once that is recorded.

-- AlterTable: branch added empty first, filled from each existing RPA's activity, then required.
ALTER TABLE "ActivityPlan" ADD COLUMN     "centre_id" INTEGER,
ADD COLUMN     "classroom_id" INTEGER,
ADD COLUMN     "created_by" INTEGER,
ADD COLUMN     "date" DATE,
ADD COLUMN     "domain_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "title" TEXT,
ALTER COLUMN "activity_id" DROP NOT NULL;

UPDATE "ActivityPlan" p
SET "centre_id" = a."centre_id", "classroom_id" = a."classroom_id", "date" = a."date",
    "title" = a."title", "created_by" = COALESCE(p."updated_by", a."created_by")
FROM "Activity" a
WHERE a."id" = p."activity_id";

ALTER TABLE "ActivityPlan" ALTER COLUMN "centre_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "ActivityPlan_centre_id_date_idx" ON "ActivityPlan"("centre_id", "date");

-- CreateIndex
CREATE INDEX "ActivityPlan_classroom_id_date_idx" ON "ActivityPlan"("classroom_id", "date");

-- AddForeignKey
ALTER TABLE "ActivityPlan" ADD CONSTRAINT "ActivityPlan_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "Classroom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityPlan" ADD CONSTRAINT "ActivityPlan_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
