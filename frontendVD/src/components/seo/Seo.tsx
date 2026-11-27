import { useLocation } from 'react-router-dom';
import { BUSINESS } from '../../config/business';

interface SeoProps {
  title: string;
  description: string;
  path?: string;
  image?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const DEFAULT_IMAGE = `${BUSINESS.siteUrl}/og-image.jpg`;

/**
 * Metadatos por página usando el soporte nativo de React 19 para
 * title/meta/link. Para SEO en productos dinámicos se recomienda además
 * prerender en build; este componente cubre navegación y redes sociales.
 */
export function Seo({
  title,
  description,
  path,
  image = DEFAULT_IMAGE,
  noindex = false,
  jsonLd,
}: SeoProps) {
  const location = useLocation();
  const canonical = `${BUSINESS.siteUrl}${path ?? location.pathname}`;
  const fullTitle = title.includes('Variedades DANII')
    ? title
    : `${title} | ${BUSINESS.name}`;

  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta
        name="robots"
        content={noindex ? 'noindex, nofollow' : 'index, follow'}
      />
      <link rel="canonical" href={canonical} />

      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={BUSINESS.name} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={image} />
      <meta property="og:locale" content="es_CO" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      ) : null}
    </>
  );
}
