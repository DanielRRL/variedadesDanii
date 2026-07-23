import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { HorizontalCarousel } from './HorizontalCarousel';
import { ProductRailCard } from './ProductRailCard';
import { useDailyShuffled } from '../../hooks/useSeededShuffle';
import type { Product } from '../../types';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: Product[];
  seedKey: string;
  maxCards?: number;
  viewAllTo?: string;
}

export function ProductRail({ title, subtitle, products, seedKey, maxCards = 8, viewAllTo }: ProductRailProps) {
  const rotated = useDailyShuffled(products, seedKey, maxCards);

  if (rotated.length === 0) return null;

  const cardWidth = 204;

  return (
    <section className="product-rail space-y-3" aria-labelledby={`rail-${seedKey}`}>
      <div className="product-rail__header px-4 sm:px-6">
        <div>
          {subtitle && <p className="product-rail__subtitle">{subtitle}</p>}
          <h2 id={`rail-${seedKey}`} className="product-rail__title">{title}</h2>
        </div>
        {viewAllTo && (
          <Link to={viewAllTo} className="product-rail__link">
            Ver todo <ChevronRight size={16} />
          </Link>
        )}
      </div>

      <HorizontalCarousel cardWidth={cardWidth} gap={16}>
        {rotated.map((product) => (
          <div
            key={product.id}
            className="shrink-0 snap-start"
            style={{ width: cardWidth }}
          >
            <ProductRailCard product={product} />
          </div>
        ))}
      </HorizontalCarousel>
    </section>
  );
}
