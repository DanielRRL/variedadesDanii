-- DropForeignKey
ALTER TABLE "electronic_invoices" DROP CONSTRAINT "electronic_invoices_order_id_fkey";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "invoice_emailed_at" TIMESTAMP(3),
ADD COLUMN     "invoice_issued_at" TIMESTAMP(3);

-- DropTable
DROP TABLE "electronic_invoices";

-- DropEnum
DROP TYPE "InvoiceStatus";

-- CreateTable
CREATE TABLE "invoice_counters" (
    "year" INTEGER NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "invoice_counters_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_invoice_number_key" ON "orders"("invoice_number");
