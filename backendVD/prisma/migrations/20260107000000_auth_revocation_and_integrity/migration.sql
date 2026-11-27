-- AlterTable
ALTER TABLE "users" ADD COLUMN     "password_changed_at" TIMESTAMP(3),
ADD COLUMN     "token_version" INTEGER NOT NULL DEFAULT 0;

-- Indices para consultas de panel y billeteras.
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");
CREATE INDEX "orders_sale_channel_created_at_idx" ON "orders"("sale_channel", "created_at");
CREATE INDEX "gram_transactions_reference_id_idx" ON "gram_transactions"("reference_id");
CREATE INDEX "loyalty_transactions_reference_id_idx" ON "loyalty_transactions"("reference_id");
CREATE INDEX "payments_confirmed_by_id_idx" ON "payments"("confirmed_by_id");
CREATE INDEX "essence_redemptions_cancelled_by_id_idx" ON "essence_redemptions"("cancelled_by_id");

-- Reglas de integridad. NOT VALID evita bloquear el despliegue si hay datos
-- historicos inconsistentes; luego se validan con ALTER TABLE ... VALIDATE.
ALTER TABLE "gram_accounts" ADD CONSTRAINT "gram_accounts_current_grams_check"
  CHECK ("current_grams" >= 0 AND "current_grams" <= 13) NOT VALID;
ALTER TABLE "loyalty_accounts" ADD CONSTRAINT "loyalty_accounts_points_check"
  CHECK ("points" >= 0) NOT VALID;
ALTER TABLE "products" ADD CONSTRAINT "products_stock_units_check"
  CHECK ("stock_units" >= 0) NOT VALID;
ALTER TABLE "essences" ADD CONSTRAINT "essences_stock_ml_check"
  CHECK ("stock_ml" >= 0) NOT VALID;
ALTER TABLE "bottles" ADD CONSTRAINT "bottles_stock_units_check"
  CHECK ("stock_units" >= 0) NOT VALID;
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_check"
  CHECK ("total" >= 0) NOT VALID;
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check"
  CHECK ("amount" >= 0) NOT VALID;
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_usage_count_check"
  CHECK ("usage_count" >= 0) NOT VALID;
ALTER TABLE "game_tokens" ADD CONSTRAINT "game_tokens_grams_won_check"
  CHECK ("grams_won" >= 0) NOT VALID;
ALTER TABLE "essence_redemptions" ADD CONSTRAINT "essence_redemptions_grams_used_check"
  CHECK ("grams_used" > 0) NOT VALID;
