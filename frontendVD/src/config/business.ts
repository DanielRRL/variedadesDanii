/**
 * Datos oficiales del negocio. Una sola fuente para web, WhatsApp, SEO y
 * mensajes de pago. No duplicar números ni direcciones en las páginas.
 */
export const BUSINESS = {
  name: 'Variedades DANII',
  shortName: 'Variedades DANII',
  address:
    'Calle 18 #15-26, San Andresito, Centro Comercial Popular, Local 1, Armenia, Quindío',
  city: 'Armenia',
  department: 'Quindío',
  country: 'CO',
  phone: '300 383 7442',
  phoneIntl: '573003837442',
  whatsapp: '573003837442',
  nequi: '300 383 7442',
  breB: '300 383 7442',
  email: 'contacto@variedadesdanii.com',
  schedule: [
    { days: 'Lunes a sábado', hours: '9:00 a.m. – 7:00 p.m.' },
    { days: 'Domingo', hours: '10:00 a.m. – 2:00 p.m.' },
  ],
  siteUrl: (import.meta.env.VITE_SITE_URL as string | undefined) || 'https://variedadesdanii.com',
} as const;

export type OnlinePaymentMethod = 'NEQUI' | 'BREB';
export type POSPaymentMethod = OnlinePaymentMethod | 'CASH';

/** Métodos que se muestran en el checkout web. */
export const ONLINE_PAYMENT_METHODS: Array<{
  value: OnlinePaymentMethod;
  label: string;
  description: string;
  destination: string;
}> = [
  {
    value: 'NEQUI',
    label: 'Nequi',
    description: 'Transferencia a Nequi',
    destination: BUSINESS.nequi,
  },
  {
    value: 'BREB',
    label: 'Bre-B / Llave',
    description: 'Transferencia desde cualquier banco a la llave Nequi',
    destination: BUSINESS.breB,
  },
];

/** Métodos que se pueden registrar en el POS. */
export const POS_PAYMENT_METHODS: Array<{ value: POSPaymentMethod; label: string }> = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'NEQUI', label: 'Nequi' },
  { value: 'BREB', label: 'Bre-B' },
];

export const PAYMENT_LABELS: Record<string, string> = {
  NEQUI: 'Nequi',
  BREB: 'Bre-B / Llave',
  CASH: 'Efectivo',
};

/** URL de WhatsApp con un mensaje opcional. */
export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${BUSINESS.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Enlace de WhatsApp para consultar un producto concreto. */
export function productWhatsappUrl(name: string, url: string): string {
  return whatsappUrl(
    `Hola ${BUSINESS.name}, quiero consultar disponibilidad de "${name}".\n${url}`,
  );
}

/** Enlace de WhatsApp para enviar el comprobante de un pedido. */
export function paymentWhatsappUrl(data: {
  orderNumber: string;
  total: number;
  paymentLabel: string;
  deliveryType: string;
  deliveryAddress?: string;
}): string {
  const formattedTotal = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(data.total);
  return whatsappUrl(
    `Hola ${BUSINESS.name}, acabo de realizar mi pedido.\n\n` +
      `Pedido: ${data.orderNumber}\n` +
      `Total: ${formattedTotal}\n` +
      `Método: ${data.paymentLabel}\n` +
      `Entrega: ${
        data.deliveryType === 'DELIVERY' || data.deliveryType === 'delivery'
          ? `Domicilio — ${data.deliveryAddress ?? ''}`
          : 'Recojo en tienda'
      }\n\nAdjunto mi comprobante de pago.`,
  );
}
