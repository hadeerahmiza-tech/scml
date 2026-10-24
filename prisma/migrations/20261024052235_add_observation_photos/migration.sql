-- CreateTable
CREATE TABLE "ObservationPhoto" (
    "id" SERIAL NOT NULL,
    "observation_id" INTEGER NOT NULL,
    "file_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObservationPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ObservationPhoto_observation_id_idx" ON "ObservationPhoto"("observation_id");

-- AddForeignKey
ALTER TABLE "ObservationPhoto" ADD CONSTRAINT "ObservationPhoto_observation_id_fkey" FOREIGN KEY ("observation_id") REFERENCES "Observation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObservationPhoto" ADD CONSTRAINT "ObservationPhoto_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "FileObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
