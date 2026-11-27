-- CreateEnum
CREATE TYPE "OrderItemType" AS ENUM ('PRODUCT', 'ESSENCE');

-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('PICKUP', 'DELIVERY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DiscountType" ADD VALUE 'LOYALTY_LEVEL';
ALTER TYPE "DiscountType" ADD VALUE 'POINTS_REDEEM';
ALTER TYPE "DiscountType" ADD VALUE 'MANUAL';

-- DropForeignKey
ALTER TABLE "addresses" DROP CONSTRAINT "addresses_user_id_fkey";

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_address_id_fkey";

-- AlterTable
ALTER TABLE "essences" ADD COLUMN     "stock_ml" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "bottles" ADD COLUMN     "stock_units" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders"
ADD COLUMN     "created_by_id" TEXT,
ADD COLUMN     "delivery_address" TEXT,
ADD COLUMN     "delivery_fee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "delivery_type" "DeliveryType" NOT NULL DEFAULT 'PICKUP';

-- Backfill: conservar la direccion historica antes de eliminar addresses.
UPDATE "orders" o
SET "delivery_address" = CONCAT_WS(', ', a."address", a."city", NULLIF(a."detail", ''))
FROM "addresses" a
WHERE o."address_id" = a."id";

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "essence_id" TEXT,
ADD COLUMN     "item_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "item_type" "OrderItemType" NOT NULL DEFAULT 'PRODUCT',
ADD COLUMN     "ml_quantity" DOUBLE PRECISION,
ADD COLUMN     "oz" DOUBLE PRECISION,
ALTER COLUMN "product_id" DROP NOT NULL;

-- Backfill: snapshot del nombre actual del producto.
UPDATE "order_items" oi
SET "item_name" = p."name"
FROM "products" p
WHERE oi."product_id" = p."id" AND oi."item_name" = '';

-- AlterTable
ALTER TABLE "payments" DROP COLUMN "gateway_ref",
DROP COLUMN "gateway_response",
ADD COLUMN     "confirmed_at" TIMESTAMP(3),
ADD COLUMN     "confirmed_by_id" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "reference" TEXT;

-- Backfill de saldos materializados desde el historial de movimientos.
UPDATE "essences" e
SET "stock_ml" = COALESCE((
  SELECT SUM(CASE WHEN m."type" = 'IN' THEN m."ml" ELSE -m."ml" END)
  FROM "essence_movements" m WHERE m."essence_id" = e."id"
), 0);

UPDATE "bottles" b
SET "stock_units" = COALESCE((
  SELECT SUM(CASE WHEN m."type" = 'IN' THEN m."quantity" ELSE -m."quantity" END)
  FROM "bottle_movements" m WHERE m."bottle_id" = b."id"
), 0);

-- Eliminar la libreta de direcciones (ya migrada a snapshot en orders).
ALTER TABLE "orders" DROP COLUMN "address_id";
DROP TABLE "addresses";

-- CreateIndex
CREATE INDEX "order_items_essence_id_idx" ON "order_items"("essence_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_essence_id_fkey" FOREIGN KEY ("essence_id") REFERENCES "essences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
