-- AlterTable
ALTER TABLE "Centre" ADD COLUMN     "brand_color" TEXT,
ADD COLUMN     "logo_file_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Centre_logo_file_id_key" ON "Centre"("logo_file_id");

-- AddForeignKey
ALTER TABLE "Centre" ADD CONSTRAINT "Centre_logo_file_id_fkey" FOREIGN KEY ("logo_file_id") REFERENCES "FileObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
