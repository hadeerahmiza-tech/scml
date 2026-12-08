-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN     "image_file_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Announcement_image_file_id_key" ON "Announcement"("image_file_id");

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_image_file_id_fkey" FOREIGN KEY ("image_file_id") REFERENCES "FileObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

