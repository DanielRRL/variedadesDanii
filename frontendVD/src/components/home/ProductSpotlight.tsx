import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, Plus } from 'lucide-react';
import clsx from 'clsx';
import type { HomeCatalogItem, HomeHighlights } from '../../types';
import { formatCOP } from '../../utils/format';
import { getImageSrc } from '../../utils/imageUtils';
import { useAuthStore } from '../../stores/authStore';
import { useFavoriteStore } from '../../stores/favoriteStore';
import styles from './ProductSpotlight.module.css';

type TabKey = 'bestSellers' | 'favorites' | 'daily' | 'recommended';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'bestSellers', label: 'Más vendidos' },
  { key: 'favorites', label: 'Favoritos' },
  { key: 'daily', label: 'Del día' },
  { key: 'recommended', label: 'Recomendados' },
];

interface ProductSpotlightProps {
  highlights: HomeHighlights;
  onAdd: (item: HomeCatalogItem) => void;
}

function uniqueItems(items: HomeCatalogItem[]): HomeCatalogItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function ProductSpotlight({ highlights, onAdd }: ProductSpotlightProps) {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isFavorited = useFavoriteStore((s) => s.isFavorited);
  const toggleFavorite = useFavoriteStore((s) => s.toggle);
  const [activeTab, setActiveTab] = useState<TabKey>('bestSellers');

  const tabItems = useMemo<Record<TabKey, HomeCatalogItem[]>>(() => {
    const daily = uniqueItems([
      ...(highlights.dailyPick ? [highlights.dailyPick] : []),
      ...highlights.recommended,
    ]).slice(0, 8);
    return {
      bestSellers: highlights.bestSellers,
      favorites: highlights.favorites,
      daily,
      recommended: highlights.recommended,
    };
  }, [highlights]);

  const items = tabItems[activeTab];

  const handleFavorite = async (item: HomeCatalogItem) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      await toggleFavorite(item.kind === 'ESSENCE' ? 'essence' : 'product', item.id);
    } catch {
      // The visual state is reverted by the store.
    }
  };

  return (
    <section className={styles.section} aria-labelledby="spotlight-title">
      <div className={styles.inner}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Selección DANII</p>
            <h2 id="spotlight-title" className={styles.title}>Piezas que se van rápido</h2>
          </div>
          <Link to="/catalogo" className={styles.link}>
            Ver catálogo completo <ArrowRight size={15} />
          </Link>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Colecciones destacadas">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={clsx(styles.tab, activeTab === tab.key && styles.tabActive)}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={styles.grid} role="tabpanel">
          {items.length === 0 ? (
            <p className={styles.empty}>Estamos preparando la próxima selección.</p>
          ) : items.map((item) => {
            const href = item.kind === 'ESSENCE' ? `/esencia/${item.id}` : `/productos/${item.id}`;
            const favorited = isFavorited(item.kind === 'ESSENCE' ? 'essence' : 'product', item.id);
            const meta = [
              item.brand,
              item.family,
              item.productType === 'LOTION' ? 'Loción' : item.productType,
              item.gender === 'MUJER' ? 'Mujer' : item.gender === 'HOMBRE' ? 'Hombre' : 'Unisex',
            ].filter(Boolean).join(' · ');

            return (
              <article key={`${item.kind}-${item.id}`} className={styles.card}>
                <div className={styles.imageWrap}>
                  <Link to={href} aria-label={item.name}>
                    {item.photoUrl ? (
                      <img className={styles.image} src={getImageSrc(item.photoUrl)} alt={item.name} loading="lazy" />
                    ) : null}
                  </Link>
                  {item.freeShipping && <span className={styles.badge}>Envío gratis</span>}
                  <button
                    type="button"
                    className={clsx(styles.favorite, favorited && styles.favoriteActive)}
                    onClick={() => handleFavorite(item)}
                    aria-label={favorited ? `Quitar ${item.name} de favoritos` : `Guardar ${item.name} en favoritos`}
                  >
                    <Heart size={15} fill={favorited ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className={styles.info}>
                  <p className={styles.meta}>{meta || 'Selección DANII'}</p>
                  <Link to={href} className={styles.name}>{item.name}</Link>
                  <p className={styles.price}>{formatCOP(item.priceFrom)}</p>
                  <p className={styles.stock}>
                    <span className={styles.stockDot} /> Disponible en Armenia
                  </p>
                  <button type="button" className={styles.add} onClick={() => onAdd(item)}>
                    <Plus size={13} /> {item.kind === 'ESSENCE' ? 'Elegir onzas' : 'Agregar'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
