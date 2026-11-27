import { BUSINESS } from '../config/business';

export function localBusinessJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: BUSINESS.name,
    url: BUSINESS.siteUrl,
    telephone: `+${BUSINESS.phoneIntl}`,
    image: `${BUSINESS.siteUrl}/og-image.jpg`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: BUSINESS.address,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.department,
      addressCountry: BUSINESS.country,
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ],
        opens: '09:00',
        closes: '19:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: 'Sunday',
        opens: '10:00',
        closes: '14:00',
      },
    ],
    priceRange: '$',
    currenciesAccepted: 'COP',
    paymentAccepted: 'Nequi, Bre-B, Efectivo',
  };
}

export function productJsonLd(product: {
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  price: number;
  stockUnits: number;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description ?? undefined,
    image: product.photoUrl ? [product.photoUrl] : undefined,
    url: product.url,
    brand: {
      '@type': 'Brand',
      name: BUSINESS.name,
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'COP',
      price: product.price,
      availability:
        product.stockUnits > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: product.url,
    },
  };
}

export function essenceJsonLd(essence: {
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  price: number;
  available: boolean;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: essence.name,
    description: essence.description ?? undefined,
    image: essence.photoUrl ? [essence.photoUrl] : undefined,
    url: essence.url,
    brand: {
      '@type': 'Brand',
      name: BUSINESS.name,
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'COP',
      price: essence.price,
      availability: essence.available
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: essence.url,
    },
  };
}
