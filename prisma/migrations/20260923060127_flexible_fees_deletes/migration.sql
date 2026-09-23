-- AlterTable
ALTER TABLE "FeePlan" ADD COLUMN     "child_id" INTEGER,
ADD COLUMN     "excluded_child_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "Observation" ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "Child"("id") ON DELETE SET NULL ON UPDATE CASCADE;
