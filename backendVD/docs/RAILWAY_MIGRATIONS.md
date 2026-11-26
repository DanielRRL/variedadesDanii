# Migraciones en Railway

La base de datos de producción fue creada con `prisma db push`, por lo que no
tiene historial en `_prisma_migrations`. Antes del primer despliegue con
`prisma migrate deploy` hay que marcar el baseline como aplicado.

## 1. Respaldo obligatorio

```bash
pg_dump "$DATABASE_URL" -Fc -f backup-variedades-$(date +%Y%m%d-%H%M).dump
```

Además, crear un backup manual en Railway:
Postgres service -> Settings -> Backups -> Create backup.

## 2. Marcar baseline (solo una vez)

Con el proyecto enlazado a Railway o con `DATABASE_URL` apuntando a producción:

```bash
npx prisma migrate resolve --applied 20260101000000_baseline
```

Esto no ejecuta SQL: solo registra que el esquema actual ya existe.

## 3. Aplicar migraciones

```bash
npx prisma migrate deploy
```

El contenedor ejecuta este comando al arrancar. Si el baseline no fue marcado,
el arranque fallará con P3005; en ese caso ejecutar el paso 2 y redeployar.

## 4. Verificación

```bash
npx prisma migrate status
```

Debe reportar todas las migraciones aplicadas.

## 5. Prueba previa en staging

Restaurar el backup en una base de staging y ejecutar `migrate deploy` allí
antes de tocar producción. Un backup de Railway solo se restaura en el mismo
proyecto/entorno, así que para staging usar el `pg_dump`.
