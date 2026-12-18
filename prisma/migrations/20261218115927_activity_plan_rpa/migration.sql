-- A teacher's RPA (Rancangan Pelaksanaan Aktiviti) for an activity: staff only, reviewed by an admin.
-- CreateTable
CREATE TABLE "ActivityPlan" (
    "id" SERIAL NOT NULL,
    "activity_id" INTEGER NOT NULL,
    "age_group" TEXT,
    "theme" TEXT,
    "prior_knowledge" TEXT,
    "objectives" TEXT,
    "materials" TEXT,
    "space" TEXT,
    "steps" TEXT,
    "observation_notes" TEXT,
    "reflection" TEXT,
    "updated_by" INTEGER,
    "reviewed_by" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivityPlan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ActivityPlan_activity_id_key" ON "ActivityPlan"("activity_id");

-- AddForeignKey
ALTER TABLE "ActivityPlan" ADD CONSTRAINT "ActivityPlan_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
