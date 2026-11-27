# Migraciones y respaldo en Railway

La base de producción fue creada con `prisma db push`, así que no tiene
historial en `_prisma_migrations`. El primer despliegue usa el baseline.

## 1. Respaldo obligatorio

```bash
pg_dump "$DATABASE_URL" -Fc -f backup-variedades-$(date +%Y%m%d-%H%M).dump
```

En Railway, Postgres -> Settings -> Backups:
- Crear un backup manual antes de migrar.
- Programar backup diario y semanal.
- En plan Hobby el volumen llega a 5 GB; un backup manual requiere que el
  volumen no supere el 50% de su capacidad.
- Los backups se restauran solo en el mismo proyecto/entorno. Para staging
  usar el `pg_dump`, no el backup de Railway.

Guardar además una copia del `pg_dump` fuera de Railway.

## 2. Baseline automático

`docker-entrypoint.sh` ejecuta `prisma migrate deploy`. Si la base ya existe
sin historial (error P3005), registra una sola vez el baseline y reintenta.

Para hacerlo manualmente:

```bash
npx prisma migrate resolve --applied 20260101000000_baseline
npx prisma migrate deploy
```

## 3. Datos antes de las restricciones

La migración `20260107000000_auth_revocation_and_integrity` agrega checks con
`NOT VALID` para no bloquear el despliegue con datos históricos. Después de
revisar y corregir datos, validar cada constraint:

```sql
ALTER TABLE "gram_accounts" VALIDATE CONSTRAINT "gram_accounts_current_grams_check";
ALTER TABLE "loyalty_accounts" VALIDATE CONSTRAINT "loyalty_accounts_points_check";
ALTER TABLE "products" VALIDATE CONSTRAINT "products_stock_units_check";
ALTER TABLE "essences" VALIDATE CONSTRAINT "essences_stock_ml_check";
ALTER TABLE "bottles" VALIDATE CONSTRAINT "bottles_stock_units_check";
ALTER TABLE "orders" VALIDATE CONSTRAINT "orders_total_check";
ALTER TABLE "payments" VALIDATE CONSTRAINT "payments_amount_check";
ALTER TABLE "referral_codes" VALIDATE CONSTRAINT "referral_codes_usage_count_check";
ALTER TABLE "game_tokens" VALIDATE CONSTRAINT "game_tokens_grams_won_check";
ALTER TABLE "essence_redemptions" VALIDATE CONSTRAINT "essence_redemptions_grams_used_check";
```

Antes de aplicar la migración de unique `referral_usages(new_user_id)` hay que
resolver duplicados históricos. Revisar también `orders.invoice_number`.

## 4. Verificación

```bash
npx prisma migrate status
```

## 5. Pruebas de integración

```bash
TEST_DATABASE_URL="postgresql://..." npm test
```

Sin `TEST_DATABASE_URL` los tests de integración real se omiten y el resto
de la suite sigue pasando.
