-- Late pickup: a child collected after the branch's closing time, charged or waived by an admin.
-- CreateEnum
CREATE TYPE "OvertimeStatus" AS ENUM ('PENDING', 'CHARGED', 'WAIVED');

-- CreateTable
CREATE TABLE "OvertimeCharge" (
    "id" SERIAL NOT NULL,
    "centre_id" INTEGER NOT NULL,
    "attendance_id" INTEGER NOT NULL,
    "child_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "closing_time" TEXT NOT NULL,
    "checked_out_at" TIMESTAMP(3) NOT NULL,
    "minutes_late" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "OvertimeStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by" INTEGER,
    "decided_at" TIMESTAMP(3),
    "note" TEXT,
    "invoice_item_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OvertimeCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OvertimeCharge_attendance_id_key" ON "OvertimeCharge"("attendance_id");

-- CreateIndex
CREATE UNIQUE INDEX "OvertimeCharge_invoice_item_id_key" ON "OvertimeCharge"("invoice_item_id");

-- CreateIndex
CREATE INDEX "OvertimeCharge_centre_id_status_idx" ON "OvertimeCharge"("centre_id", "status");

-- CreateIndex
CREATE INDEX "OvertimeCharge_child_id_status_idx" ON "OvertimeCharge"("child_id", "status");

-- AddForeignKey
ALTER TABLE "OvertimeCharge" ADD CONSTRAINT "OvertimeCharge_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeCharge" ADD CONSTRAINT "OvertimeCharge_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeCharge" ADD CONSTRAINT "OvertimeCharge_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeCharge" ADD CONSTRAINT "OvertimeCharge_invoice_item_id_fkey" FOREIGN KEY ("invoice_item_id") REFERENCES "InvoiceItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
