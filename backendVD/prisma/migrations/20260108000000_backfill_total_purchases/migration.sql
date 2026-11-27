-- Backfill: antes el caso de uso de gramos no incrementaba total_purchases.
-- Se calcula desde las ordenes entregadas para que los clientes historicos
-- puedan desbloquear el canje sin esperar cinco compras nuevas.
UPDATE "gram_accounts" ga
SET "total_purchases" = GREATEST(
  ga."total_purchases",
  COALESCE(sub.cnt, 0)
)
FROM (
  SELECT "user_id", COUNT(*)::int AS cnt
  FROM "orders"
  WHERE "status" = 'DELIVERED'
  GROUP BY "user_id"
) sub
WHERE ga."user_id" = sub."user_id";
