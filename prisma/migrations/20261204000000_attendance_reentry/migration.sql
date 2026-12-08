-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "reentry_requested_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AttendanceReentry" (
    "id" SERIAL NOT NULL,
    "attendance_id" INTEGER NOT NULL,
    "left_at" TIMESTAMP(3) NOT NULL,
    "left_method" "CaptureMethod",
    "left_by" INTEGER,
    "picked_up_by" TEXT,
    "returned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returned_by" INTEGER,
    "method" "CaptureMethod" NOT NULL,
    "reason" TEXT NOT NULL,
    "reason_note" TEXT,

    CONSTRAINT "AttendanceReentry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AttendanceReentry_attendance_id_idx" ON "AttendanceReentry"("attendance_id");

-- AddForeignKey
ALTER TABLE "AttendanceReentry" ADD CONSTRAINT "AttendanceReentry_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

