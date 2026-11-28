-- Perfil sensorial y marca/laboratorio para productos y esencias.
ALTER TABLE "products"
  ADD COLUMN "brand" TEXT,
  ADD COLUMN "olfactive_family_id" TEXT,
  ADD COLUMN "top_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "heart_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "base_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "intensity" INTEGER,
  ADD COLUMN "duration_hours" INTEGER;

ALTER TABLE "essences"
  ADD COLUMN "top_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "heart_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "base_notes" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "intensity" INTEGER,
  ADD COLUMN "duration_hours" INTEGER;

CREATE INDEX "products_brand_idx" ON "products"("brand");
CREATE INDEX "products_olfactive_family_id_idx" ON "products"("olfactive_family_id");

ALTER TABLE "products" ADD CONSTRAINT "products_olfactive_family_id_fkey"
  FOREIGN KEY ("olfactive_family_id") REFERENCES "olfactive_families"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "products" ADD CONSTRAINT "products_intensity_check"
  CHECK ("intensity" IS NULL OR ("intensity" >= 1 AND "intensity" <= 5)) NOT VALID;
ALTER TABLE "essences" ADD CONSTRAINT "essences_intensity_check"
  CHECK ("intensity" IS NULL OR ("intensity" >= 1 AND "intensity" <= 5)) NOT VALID;
ALTER TABLE "products" ADD CONSTRAINT "products_duration_hours_check"
  CHECK ("duration_hours" IS NULL OR ("duration_hours" >= 1 AND "duration_hours" <= 24)) NOT VALID;
ALTER TABLE "essences" ADD CONSTRAINT "essences_duration_hours_check"
  CHECK ("duration_hours" IS NULL OR ("duration_hours" >= 1 AND "duration_hours" <= 24)) NOT VALID;

-- Backfill de marcas/laboratorios conocidos en los productos actuales.
UPDATE "products" SET "brand" = 'Prestige'
WHERE "brand" IS NULL AND ("name" ILIKE 'Prestige%' OR "name" ILIKE 'Estuche Prestige%');
UPDATE "products" SET "brand" = 'Expressions'
WHERE "brand" IS NULL AND ("name" ILIKE 'Expressions%' OR "name" ILIKE 'Estuche Expressions%');
