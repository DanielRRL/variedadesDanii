-- AlterEnum
ALTER TYPE "OrderItemType" ADD VALUE 'SERVICE';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "walk_in_client_email" TEXT,
ADD COLUMN     "walk_in_client_phone" TEXT;
