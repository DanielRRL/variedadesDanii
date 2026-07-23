import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Heart, Star } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useFavoriteStore } from '../../stores/favoriteStore';
import { formatCOP } from '../../utils/format';
import { getImageSrc } from '../../utils/imageUtils';
import { ESSENCE_PRICE_1OZ } from '../../utils/priceCalculator';
import type { Essence } from '../../types';

const PREMIUM_BRANDS = [
  'Chanel', 'Dior', 'Yves Saint Laurent', 'YSL', 'Givenchy', 'Hermès', 'Hermes',
  'Guerlain', 'Lancôme', 'Lancome', 'Prada', 'Versace', 'Armani', 'Giorgio Armani',
  'Tom Ford', 'Dolce & Gabbana', 'Valentino', 'Burberry', 'Balenciaga',
];

function isPremium(brand?: string) {
  if (!brand) return false;
  return PREMIUM_BRANDS.some((b) => brand.toLowerCase().includes(b.toLowerCase()));
}

interface EssenceRailCardProps {
  essence: Essence;
}

export const EssenceRailCard = memo(function EssenceRailCard({ essence }: EssenceRailCardProps) {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isFavorited = useFavoriteStore((s) => s.isFavorited);
  const toggleFavorite = useFavoriteStore((s) => s.toggle);

  const outOfStock = essence.currentStockMl === 0;
  const lowStock = essence.currentStockMl !== undefined
    && essence.currentStockMl > 0
    && essence.currentStockMl < (essence.minStockGrams ?? 30);
  const favorited = isFavorited('essence', essence.id);
  const premium = isPremium(essence.inspirationBrand);
  const rating = essence.rating ?? 0;

  const handleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated) { navigate('/login'); return; }
    try { await toggleFavorite('essence', essence.id); } catch { /* ignore */ }
  };

  return (
    <article
      onClick={() => navigate(`/esencia/${essence.id}`)}
      className={clsx('rail-card', outOfStock && 'rail-card--disabled')}
      role="listitem"
      aria-label={essence.name}
    >
      <div className="rail-card__image-wrap">
        {essence.photoUrl ? (
          <img src={getImageSrc(essence.photoUrl)} alt={essence.name} className="rail-card__image" loading="lazy" decoding="async" />
        ) : (
          <div className="rail-card__placeholder"><span>{essence.name[0]?.toUpperCase()}</span></div>
        )}

        {premium && <span className="rail-card__badge rail-card__badge--gold">ORIGINAL</span>}

        <button
          onClick={handleFavorite}
          className={clsx('rail-card__fav-btn', favorited && 'rail-card__fav-btn--active')}
          aria-label={favorited ? 'Quitar de favoritos' : 'Añadir a favoritos'}
        >
          <Heart size={14} color={favorited ? 'var(--color-brand-pink)' : 'var(--color-muted)'} fill={favorited ? 'var(--color-brand-pink)' : 'none'} strokeWidth={favorited ? 2.5 : 2} />
        </button>
      </div>

      <div className="rail-card__info">
        <h3 className="rail-card__name">{essence.name}</h3>
        {essence.inspirationBrand && (
          <p className="rail-card__brand">Inspirado en: {essence.inspirationBrand}</p>
        )}

        <div className="flex items-center gap-0.5">
          {Array.from({ length: 5 }, (_, i) => {
            const fillPct = Math.max(0, Math.min(100, (rating - i) * 100));
            return (
              <span key={i} className="relative w-3 h-3">
                <Star size={12} strokeWidth={1.5} className="text-slate-300" />
                {fillPct > 0 && (
                  <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPct}%` }}>
                    <Star size={12} strokeWidth={1.5} className="text-brand-gold fill-brand-gold" />
                  </span>
                )}
              </span>
            );
          })}
        </div>

        <p className="rail-card__price">{formatCOP(ESSENCE_PRICE_1OZ)} <span className="text-xs font-normal text-muted">/oz</span></p>

        <div className="rail-card__stock">
          <span className={clsx('rail-card__stock-dot', outOfStock ? 'rail-card__stock-dot--out' : lowStock ? 'rail-card__stock-dot--low' : 'rail-card__stock-dot--ok')} />
          <span className="rail-card__stock-text">{outOfStock ? 'Agotado' : lowStock ? 'Pocas unidades' : 'Disponible'}</span>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); navigate(`/esencia/${essence.id}`); }}
          className="rail-card__add-btn"
        >
          Ver detalles
        </button>
      </div>
    </article>
  );
});
