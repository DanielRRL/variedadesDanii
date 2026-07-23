import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Heart } from 'lucide-react';
import { useCartStore } from '../../stores/cartStore';
import { useAuthStore } from '../../stores/authStore';
import { useFavoriteStore } from '../../stores/favoriteStore';
import { formatCOP } from '../../utils/format';
import { getImageSrc } from '../../utils/imageUtils';
import type { Product } from '../../types';

const TYPE_LABELS: Record<string, string> = {
  LOTION: 'Loción', CREAM: 'Crema', SHAMPOO: 'Shampoo',
  MAKEUP: 'Maquillaje', SPLASH: 'Splash', ACCESSORY: 'Accesorio',
};

interface ProductRailCardProps {
  product: Product;
}

export const ProductRailCard = memo(function ProductRailCard({ product }: ProductRailCardProps) {
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isFavorited = useFavoriteStore((s) => s.isFavorited);
  const toggleFavorite = useFavoriteStore((s) => s.toggle);

  const outOfStock = product.stockUnits <= 0;
  const lowStock = product.stockUnits > 0 && product.stockUnits <= 3;
  const favorited = isFavorited('product', product.id);

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock) return;
    addItem(product, 1);
  };

  const handleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      await toggleFavorite('product', product.id);
    } catch { /* ignore */ }
  };

  return (
    <article
      onClick={() => navigate(`/productos/${product.id}`)}
      className={clsx('rail-card', outOfStock && 'rail-card--disabled')}
      role="listitem"
      aria-label={product.name}
    >
      <div className="rail-card__image-wrap">
        {product.photoUrl ? (
          <img
            src={getImageSrc(product.photoUrl)}
            alt={product.name}
            className="rail-card__image"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="rail-card__placeholder">
            <span>{product.name[0]?.toUpperCase()}</span>
          </div>
        )}

        <span className="rail-card__type-badge">
          {TYPE_LABELS[product.productType] ?? product.productType}
        </span>

        <button
          onClick={handleFavorite}
          className={clsx('rail-card__fav-btn', favorited && 'rail-card__fav-btn--active')}
          aria-label={favorited ? 'Quitar de favoritos' : 'Añadir a favoritos'}
        >
          <Heart
            size={14}
            color={favorited ? 'var(--color-brand-pink)' : 'var(--color-muted)'}
            fill={favorited ? 'var(--color-brand-pink)' : 'none'}
            strokeWidth={favorited ? 2.5 : 2}
          />
        </button>
      </div>

      <div className="rail-card__info">
        <h3 className="rail-card__name">{product.name}</h3>
        <p className="rail-card__price">{formatCOP(product.price)}</p>

        <div className="rail-card__stock">
          <span className={clsx(
            'rail-card__stock-dot',
            outOfStock ? 'rail-card__stock-dot--out' : lowStock ? 'rail-card__stock-dot--low' : 'rail-card__stock-dot--ok',
          )} />
          <span className="rail-card__stock-text">
            {outOfStock ? 'Agotado' : lowStock ? `Quedan ${product.stockUnits}` : 'Disponible'}
          </span>
        </div>

        <button
          onClick={handleAdd}
          disabled={outOfStock}
          className={clsx('rail-card__add-btn', outOfStock && 'rail-card__add-btn--disabled')}
        >
          {outOfStock ? 'Sin stock' : 'Agregar'}
        </button>
      </div>
    </article>
  );
});
