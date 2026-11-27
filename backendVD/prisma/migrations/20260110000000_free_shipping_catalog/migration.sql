-- Envío gratis configurable por producto y esencia.
ALTER TABLE "products" ADD COLUMN "free_shipping" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "essences" ADD COLUMN "free_shipping" BOOLEAN NOT NULL DEFAULT false;
