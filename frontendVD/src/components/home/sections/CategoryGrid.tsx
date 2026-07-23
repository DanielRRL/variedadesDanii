import { useNavigate } from 'react-router-dom';
import { ChevronRight, Droplets, Container, Sparkles, Palette, Wind, Gem } from 'lucide-react';
import type { Product } from '../../../types';
import { getImageSrc } from '../../../utils/imageUtils';

interface CategoryConfig {
  icon: typeof Droplets;
  label: string;
  slug: string;
}

const CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  LOTION:    { icon: Droplets,  label: 'Lociones',    slug: 'lotion' },
  CREAM:     { icon: Container, label: 'Cremas',      slug: 'cream' },
  SHAMPOO:   { icon: Sparkles,  label: 'Shampoo',     slug: 'shampoo' },
  MAKEUP:    { icon: Palette,   label: 'Maquillaje',  slug: 'makeup' },
  SPLASH:    { icon: Wind,      label: 'Splash',      slug: 'splash' },
  ACCESSORY: { icon: Gem,       label: 'Accesorios',  slug: 'accessory' },
};

interface CategoryGridProps {
  productsByType: Record<string, Product[]>;
}

export function CategoryGrid({ productsByType }: CategoryGridProps) {
  const navigate = useNavigate();

  const entries = Object.entries(CATEGORY_CONFIG).filter(([type]) => {
    const items = productsByType[type] ?? [];
    return items.length > 0;
  });

  if (entries.length === 0) return null;

  return (
    <div className="discovery-section__block" aria-labelledby="categories-heading">
      <div className="discovery-section__heading">
        <div>
          <div className="discovery-section__label">Explora</div>
          <h2 id="categories-heading" className="discovery-section__title">
            Por categoría
          </h2>
        </div>
      </div>

      <div className="category-grid">
        {entries.map(([type, config]) => {
          const Icon = config.icon;
          const items = productsByType[type] ?? [];
          const featured = items[0];

          return (
            <article
              key={type}
              onClick={() => navigate(`/catalogo?tipo=${config.slug}`)}
              className={`category-card category-card--${config.slug} ds-reveal-card`}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') navigate(`/catalogo?tipo=${config.slug}`);
              }}
              aria-label={`Ver ${config.label}, ${items.length} ${items.length === 1 ? 'producto' : 'productos'}`}
            >
              <div className="category-card__header">
                <div className={`category-card__icon-wrap category-card__icon-wrap--${config.slug}`}>
                  <Icon size={18} strokeWidth={1.8} />
                </div>
                <div className="category-card__info">
                  <p className="category-card__type-name">{config.label}</p>
                  <p className="category-card__count">
                    {items.length} {items.length === 1 ? 'producto' : 'productos'}
                  </p>
                </div>
              </div>

              <div className="category-card__preview">
                {featured?.photoUrl ? (
                  <img
                    src={getImageSrc(featured.photoUrl)}
                    alt={featured.name}
                    className="category-card__preview-img"
                    loading="lazy"
                  />
                ) : (
                  <div className="category-card__preview-placeholder" />
                )}
                <ChevronRight size={16} className="category-card__chevron" />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
