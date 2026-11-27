-- DropIndex
DROP INDEX "referral_usages_new_user_id_idx";

-- AlterTable
ALTER TABLE "essence_redemptions" ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "cancelled_by_id" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "grams_awarded_at" TIMESTAMP(3),
ADD COLUMN     "points_awarded_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "game_tokens_order_id_key" ON "game_tokens"("order_id");

-- CreateIndex
CREATE INDEX "referral_usages_referral_code_id_idx" ON "referral_usages"("referral_code_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_usages_new_user_id_key" ON "referral_usages"("new_user_id");
