import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Droplets, Container, Sparkles, Palette, Wind, Gem, Flower, User } from 'lucide-react';
import { useDailyShuffled } from '../../../hooks/useSeededShuffle';
import { getImageSrc } from '../../../utils/imageUtils';
import type { Product } from '../../../types';

interface CategoryConfig {
  key: string;
  title: string;
  icon: typeof Droplets;
  route: string;
  span: 'large' | 'medium' | 'small' | 'full';
  gradient: string;
}

const CATEGORIES: CategoryConfig[] = [
  {
    key: 'LOTION_MUJER', title: 'Lociones Mujer', icon: Droplets,
    route: '/catalogo?tipo=lotion&genero=mujer', span: 'large',
    gradient: 'linear-gradient(135deg, rgba(216,27,96,0.08), rgba(216,27,96,0.02))',
  },
  {
    key: 'LOTION_HOMBRE', title: 'Lociones Hombre', icon: User,
    route: '/catalogo?tipo=lotion&genero=hombre', span: 'medium',
    gradient: 'linear-gradient(135deg, rgba(21,101,192,0.08), rgba(21,101,192,0.02))',
  },
  {
    key: 'ESSENCES', title: 'Esencias', icon: Flower,
    route: '/catalogo?tipo=essence', span: 'medium',
    gradient: 'linear-gradient(135deg, rgba(249,168,37,0.08), rgba(249,168,37,0.02))',
  },
  {
    key: 'CREAM', title: 'Cremas', icon: Container,
    route: '/catalogo?tipo=cream', span: 'medium',
    gradient: 'linear-gradient(135deg, rgba(21,101,192,0.06), rgba(21,101,192,0.02))',
  },
  {
    key: 'MAKEUP', title: 'Maquillaje', icon: Palette,
    route: '/catalogo?tipo=makeup', span: 'small',
    gradient: 'linear-gradient(135deg, rgba(194,24,91,0.08), rgba(194,24,91,0.02))',
  },
  {
    key: 'SHAMPOO', title: 'Cabello', icon: Sparkles,
    route: '/catalogo?tipo=shampoo', span: 'small',
    gradient: 'linear-gradient(135deg, rgba(123,31,162,0.08), rgba(123,31,162,0.02))',
  },
  {
    key: 'SPLASH', title: 'Splash', icon: Wind,
    route: '/catalogo?tipo=splash', span: 'small',
    gradient: 'linear-gradient(135deg, rgba(0,131,143,0.08), rgba(0,131,143,0.02))',
  },
  {
    key: 'ACCESSORY', title: 'Accesorios', icon: Gem,
    route: '/catalogo?tipo=accessory', span: 'full',
    gradient: 'linear-gradient(135deg, rgba(249,168,37,0.06), rgba(249,168,37,0.02))',
  },
];

const ACCENT_COLORS: Record<string, string> = {
  LOTION_MUJER: '#D81B60',
  LOTION_HOMBRE: '#1565C0',
  ESSENCES: '#F9A825',
  CREAM: '#1565C0',
  MAKEUP: '#C2185B',
  SHAMPOO: '#7B1FA2',
  SPLASH: '#00838F',
  ACCESSORY: '#F9A825',
};

interface BentoCardProps {
  config: CategoryConfig;
  count: number;
  products: Product[];
}

const BentoCard = memo(function BentoCard({ config, count, products }: BentoCardProps) {
  const { key, title, icon: Icon, route, span, gradient } = config;
  const accent = ACCENT_COLORS[key];

  const shuffled = useDailyShuffled(products.filter((p) => p.stockUnits > 0), `home-bento-${key}`, 1);
  const preview = shuffled[0];

  return (
    <Link
      to={route}
      className={`home-catalog-bento__card home-catalog-bento__card--${span}`}
      aria-label={`${title}, ${count} ${count === 1 ? 'producto' : 'productos'}`}
    >
      <div className="home-catalog-bento__card-bg" style={{ background: gradient }} />

      {preview?.photoUrl && (
        <img
          src={getImageSrc(preview.photoUrl)}
          alt={preview.name}
          className="home-catalog-bento__preview-img"
          loading="lazy"
          decoding="async"
        />
      )}

      <div className="home-catalog-bento__content">
        <span className="home-catalog-bento__icon-wrap" style={{ background: `${accent}18` }}>
          <Icon size={20} strokeWidth={1.5} style={{ color: accent }} />
        </span>
        <div>
          <h3 className="home-catalog-bento__title">{title}</h3>
          <p className="home-catalog-bento__count">
            {count} {count === 1 ? 'producto' : 'productos'}
          </p>
        </div>
      </div>

      <span className="home-catalog-bento__arrow" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </span>
    </Link>
  );
});

interface CatalogBentoSectionProps {
  productsByType: Record<string, Product[]>;
  essenceCount: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

export function CatalogBentoSection({
  productsByType,
  essenceCount,
  isLoading,
  isError,
  onRetry,
}: CatalogBentoSectionProps) {
  const visibleCategories = useMemo(
    () => CATEGORIES.filter((c) => {
      if (c.key === 'ESSENCES') return true;
      return (productsByType[c.key] ?? []).length > 0;
    }),
    [productsByType],
  );

  return (
    <section className="home-catalog-bento home-section" aria-labelledby="catalog-bento-heading">
      <div className="home-catalog-bento__inner">
        <div className="home-catalog-bento__header">
          <div>
            <p className="home-catalog-bento__label">Catálogo</p>
            <h2 id="catalog-bento-heading" className="home-catalog-bento__heading-title">
              Explora nuestras categorías
            </h2>
          </div>
        </div>

        {isLoading && (
          <div className="home-catalog-bento__grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={`home-catalog-bento__card-skeleton home-catalog-bento__card-skeleton--${i === 0 ? 'large' : i % 2 === 0 ? 'medium' : 'small'}`}>
                <div className="home-catalog-bento__skeleton-shimmer" />
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="home-catalog-bento__error">
            <p className="home-catalog-bento__error-text">No pudimos cargar las categorías.</p>
            <button onClick={onRetry} className="home-catalog-bento__error-btn">Reintentar</button>
          </div>
        )}

        {!isLoading && !isError && visibleCategories.length > 0 && (
          <div className="home-catalog-bento__grid">
            {visibleCategories.map((config) => {
              if (config.key === 'ESSENCES') {
                return (
                  <BentoCard
                    key={config.key}
                    config={config}
                    count={essenceCount}
                    products={productsByType['LOTION_MUJER'] ?? []}
                  />
                );
              }
              const items = productsByType[config.key] ?? [];
              return (
                <BentoCard
                  key={config.key}
                  config={config}
                  count={items.length}
                  products={items}
                />
              );
            })}
          </div>
        )}

        {!isLoading && !isError && visibleCategories.length === 0 && (
          <p className="home-catalog-bento__empty">No hay categorías disponibles por el momento.</p>
        )}
      </div>
    </section>
  );
}
