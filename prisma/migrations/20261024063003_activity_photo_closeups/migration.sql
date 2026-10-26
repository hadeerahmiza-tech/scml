-- AlterTable
ALTER TABLE "ActivityPhoto" ADD COLUMN     "child_id" INTEGER;

-- CreateIndex
CREATE INDEX "ActivityPhoto_activity_id_child_id_idx" ON "ActivityPhoto"("activity_id", "child_id");

-- AddForeignKey
ALTER TABLE "ActivityPhoto" ADD CONSTRAINT "ActivityPhoto_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
