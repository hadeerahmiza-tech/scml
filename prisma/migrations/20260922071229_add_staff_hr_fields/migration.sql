-- AlterTable
ALTER TABLE "User" ADD COLUMN     "bank_account_number" TEXT,
ADD COLUMN     "bank_name" TEXT,
ADD COLUMN     "guardian_name" TEXT,
ADD COLUMN     "guardian_phone" TEXT,
ADD COLUMN     "guardian_relationship" TEXT,
ADD COLUMN     "has_kap_certificate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "income_tax_number" TEXT,
ADD COLUMN     "kwsp_number" TEXT,
ADD COLUMN     "spouse_name" TEXT,
ADD COLUMN     "spouse_phone" TEXT,
ADD COLUMN     "spouse_relationship" TEXT,
ADD COLUMN     "staff_number" TEXT;
