import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Heart, Plus, ShoppingBag } from 'lucide-react';
import clsx from 'clsx';
import { useAuthStore } from '../../stores/authStore';
import { useCartStore } from '../../stores/cartStore';
import { useFavoriteStore } from '../../stores/favoriteStore';
import { useToastStore } from '../../stores/toastStore';
import { formatCOP } from '../../utils/format';
import { getImageSrc } from '../../utils/imageUtils';
import type { CatalogEntry } from '../../types/catalog';
import type { Product } from '../../types';
import styles from './CatalogCard.module.css';

const TYPE_LABELS: Record<string, string> = {
  LOTION: 'Loción',
  CREAM: 'Crema',
  SHAMPOO: 'Shampoo',
  MAKEUP: 'Maquillaje',
  SPLASH: 'Splash',
  ACCESSORY: 'Accesorio',
  ESSENCE: 'Esencia',
};

const GENDER_LABELS: Record<string, string> = {
  MUJER: 'Mujer',
  HOMBRE: 'Hombre',
  UNISEX: 'Unisex',
};

export function CatalogCard({ item }: { item: CatalogEntry }) {
  const navigate = useNavigate();
  const addItem = useCartStore((state) => state.addItem);
  const cartItems = useCartStore((state) => state.items);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isFavorited = useFavoriteStore((state) => state.isFavorited);
  const toggleFavorite = useFavoriteStore((state) => state.toggle);
  const addToast = useToastStore((state) => state.addToast);
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const isEssence = item.kind === 'ESSENCE';
  const href = isEssence ? `/esencia/${item.id}` : `/productos/${item.id}`;
  const favorited = isFavorited(isEssence ? 'essence' : 'product', item.id);
  const outOfStock = item.stock <= 0;
  const lowStock = !outOfStock && item.stock <= 5;
  const inCart = cartItems.some((line) => line.productId === item.id);
  const typeLabel = TYPE_LABELS[item.productType] ?? item.productType;
  const meta = isEssence
    ? [item.family, GENDER_LABELS[item.gender] ?? item.gender].filter(Boolean).join(' · ')
    : [typeLabel, GENDER_LABELS[item.gender] ?? item.gender].filter(Boolean).join(' · ');

  const handleOpen = () => navigate(href);

  const handleFavorite = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      await toggleFavorite(isEssence ? 'essence' : 'product', item.id);
    } catch {
      addToast('No pudimos guardar el favorito.', 'error');
    }
  };

  const handleAction = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (isEssence) {
      navigate(href);
      return;
    }
    if (outOfStock) return;

    addItem({
      id: item.id,
      name: item.name,
      productType: item.productType as Product['productType'],
      price: item.price,
      active: true,
      stockUnits: item.stock,
      photoUrl: item.photoUrl ?? undefined,
      gender: item.gender as Product['gender'],
      freeShipping: item.freeShipping,
    }, 1);
    setJustAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 1600);
  };

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <article className={styles.card} aria-label={item.name}>
      <div className={styles.media} onClick={handleOpen} role="button" tabIndex={0} onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleOpen();
        }
      }}>
        {item.photoUrl ? (
          <img className={styles.image} src={getImageSrc(item.photoUrl)} alt={item.name} loading="lazy" />
        ) : (
          <span className={styles.placeholder}>{item.name.charAt(0)}</span>
        )}
        <span className={styles.typeBadge}>{typeLabel}</span>
        {item.freeShipping && <span className={styles.shippingBadge}>Envío gratis</span>}
        <button
          type="button"
          className={clsx(styles.favorite, favorited && styles.favoriteActive)}
          onClick={handleFavorite}
          aria-label={favorited ? `Quitar ${item.name} de favoritos` : `Guardar ${item.name} en favoritos`}
        >
          <Heart size={15} fill={favorited ? 'currentColor' : 'none'} />
        </button>
        {outOfStock && (
          <>
            <span className={styles.outOfStock} />
            <span className={styles.outLabel}>Agotado</span>
          </>
        )}
      </div>

      <div className={styles.info}>
        <span className={styles.eyebrow}>{item.brand || (isEssence ? 'Inspiración' : 'Selección DANII')}</span>
        <a className={styles.name} href={href} onClick={(event) => { event.preventDefault(); handleOpen(); }}>
          {item.name}
        </a>
        <p className={styles.meta}>{meta}</p>
        <div className={styles.priceRow}>
          <span className={styles.price}>{formatCOP(item.price)}</span>
          {isEssence && <span className={styles.priceUnit}>/oz</span>}
        </div>
        <p className={styles.stock}>
          <span className={clsx(styles.stockDot, lowStock && styles.stockDotLow, outOfStock && styles.stockDotOut)} />
          {outOfStock ? 'Agotado' : lowStock ? `Quedan ${item.stock}` : 'Disponible'}
        </p>
        <button type="button" className={clsx(styles.action, justAdded && !isEssence && styles.added)} onClick={handleAction} disabled={outOfStock}>
          {isEssence ? <><ShoppingBag size={13} /> Elegir onzas</> : justAdded || inCart ? <><Check size={13} /> Agregado</> : <><Plus size={13} /> Agregar</>}
        </button>
      </div>
    </article>
  );
}
