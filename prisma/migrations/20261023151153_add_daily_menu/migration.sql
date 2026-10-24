-- CreateTable
CREATE TABLE "DailyMenu" (
    "id" SERIAL NOT NULL,
    "centre_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "meal_slot" "MealSlot" NOT NULL,
    "description" TEXT NOT NULL,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyMenu_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyMenu_centre_id_idx" ON "DailyMenu"("centre_id");

-- CreateIndex
CREATE INDEX "DailyMenu_date_idx" ON "DailyMenu"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyMenu_centre_id_date_meal_slot_key" ON "DailyMenu"("centre_id", "date", "meal_slot");

-- AddForeignKey
ALTER TABLE "DailyMenu" ADD CONSTRAINT "DailyMenu_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "Centre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
