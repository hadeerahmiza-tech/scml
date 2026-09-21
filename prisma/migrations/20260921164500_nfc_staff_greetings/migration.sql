-- CreateEnum
CREATE TYPE "GreetingCategory" AS ENUM ('GENERAL', 'MORNING', 'AFTERNOON', 'EVENING');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "nfc_uid" TEXT;

-- CreateTable
CREATE TABLE "GreetingMessage" (
    "id" SERIAL NOT NULL,
    "text" TEXT NOT NULL,
    "category" "GreetingCategory" NOT NULL DEFAULT 'GENERAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GreetingMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffWellnessCheck" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "celsius" DECIMAL(4,1),
    "is_fever" BOOLEAN NOT NULL DEFAULT false,
    "method" "CaptureMethod",
    "device_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffWellnessCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffWellnessCheck_user_id_date_key" ON "StaffWellnessCheck"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "User_nfc_uid_key" ON "User"("nfc_uid");

-- AddForeignKey
ALTER TABLE "StaffWellnessCheck" ADD CONSTRAINT "StaffWellnessCheck_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

