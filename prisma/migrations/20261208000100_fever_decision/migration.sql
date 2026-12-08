-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "fever_decided_at" TIMESTAMP(3),
ADD COLUMN     "fever_decided_by" INTEGER,
ADD COLUMN     "fever_decision" TEXT;
