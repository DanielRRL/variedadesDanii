/**
 * Estados que representan una venta valida para metricas y reportes.
 * PENDING aun no es ingreso; CANCELLED no cuenta.
 */
export const SALE_STATUSES = [
  "PAID",
  "PREPARING",
  "READY",
  "SHIPPED",
  "DELIVERED",
] as const;

/** Estados que representan ingresos efectivamente confirmados. */
export const REVENUE_STATUSES = ["PAID", "READY", "DELIVERED"] as const;
