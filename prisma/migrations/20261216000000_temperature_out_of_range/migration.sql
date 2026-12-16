-- A reading outside 34.0–42.0 °C that staff saved anyway, after the warning to check again.
ALTER TABLE "TemperatureReading" ADD COLUMN "out_of_range" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "StaffWellnessCheck" ADD COLUMN "out_of_range" BOOLEAN NOT NULL DEFAULT false;
