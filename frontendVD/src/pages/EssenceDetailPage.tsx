import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Heart, MessageCircle, Share2, ShoppingBag } from 'lucide-react';
import { getEssenceById, getEssences } from '../services/api';
import { useAuthStore } from '../stores/authStore';
import { useCartStore } from '../stores/cartStore';
import { useFavoriteStore } from '../stores/favoriteStore';
import { useToastStore } from '../stores/toastStore';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { StoreFooter } from '../components/layout/StoreFooter';
import { FloatingWhatsApp } from '../components/layout/FloatingWhatsApp';
import { HomeHeader } from '../components/home/HomeHeader';
import { HomeTrustBar } from '../components/home/HomeTrustBar';
import { CatalogCard } from '../components/catalog/CatalogCard';
import { ScentProfile } from '../components/catalog/ScentProfile';
import { Seo } from '../components/seo/Seo';
import { essenceJsonLd } from '../utils/structuredData';
import { formatCOP } from '../utils/format';
import { getImageSrc } from '../utils/imageUtils';
import { getEssencePrice } from '../utils/priceCalculator';
import { BUSINESS, productWhatsappUrl } from '../config/business';
import type { Essence, Product } from '../types';
import type { CatalogEntry } from '../types/catalog';
import styles from './ProductPage.module.css';

const GENDER_LABELS: Record<string, string> = {
  MUJER: 'Mujer',
  HOMBRE: 'Hombre',
  UNISEX: 'Unisex',
};

function parseEssences(data: unknown): Essence[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.essences)) return record.essences as Essence[];
    if (record.data && typeof record.data === 'object') {
      const inner = record.data as Record<string, unknown>;
      if (Array.isArray(inner.essences)) return inner.essences as Essence[];
      if (Array.isArray(inner)) return inner as Essence[];
    }
    if (Array.isArray(record.data)) return record.data as Essence[];
  }
  return [];
}

function toEntry(essence: Essence): CatalogEntry {
  return {
    id: essence.id,
    kind: 'ESSENCE',
    name: essence.name,
    productType: 'ESSENCE',
    gender: essence.gender ?? 'UNISEX',
    price: getEssencePrice(1, false),
    stock: essence.currentStockMl ?? 0,
    freeShipping: Boolean(essence.freeShipping),
    photoUrl: essence.photoUrl,
    brand: essence.house?.name ?? essence.inspirationBrand ?? null,
    family: essence.olfactiveFamily?.name ?? null,
    familyTags: [essence.olfactiveFamily?.name, ...(essence.olfactiveTags ?? []).map((tag) => tag.name)].filter((name): name is string => Boolean(name)),
    createdAt: (essence as Essence & { createdAt?: string }).createdAt,
  };
}

export default function EssenceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const cartItems = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isFavorited = useFavoriteStore((state) => state.isFavorited);
  const toggleFavorite = useFavoriteStore((state) => state.toggle);
  const addToast = useToastStore((state) => state.addToast);
  const [selectedOz, setSelectedOz] = useState(1);
  const [customOz, setCustomOz] = useState('');
  const [useCustomOz, setUseCustomOz] = useState(false);
  const [added, setAdded] = useState(false);

  const { data: essenceRes, isLoading, isError } = useQuery({
    queryKey: ['essence', id],
    queryFn: () => getEssenceById(id!),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
  const essence: Essence | null = essenceRes?.data ?? null;

  const { data: essencesRes } = useQuery({
    queryKey: ['essences', 'related'],
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 2 * 60_000,
  });
  const related = useMemo(() => {
    if (!essence) return [];
    const family = essence.olfactiveFamily?.name?.toLowerCase();
    return parseEssences(essencesRes?.data ?? essencesRes)
      .filter((item) => item.id !== essence.id && item.active !== false && (!family || item.olfactiveFamily?.name?.toLowerCase() === family))
      .slice(0, 4)
      .map(toEntry);
  }, [essence, essencesRes]);

  const effectiveOz = useCustomOz ? Number.parseFloat(customOz) || 0 : selectedOz;
  const price = essence ? getEssencePrice(effectiveOz, false) : 0;
  const outOfStock = !essence || (essence.currentStockMl ?? 0) <= 0;
  const canAdd = Boolean(essence && !outOfStock && effectiveOz > 0);
  const favorited = id ? isFavorited('essence', id) : false;
  const hasScent = Boolean(
    essence?.topNotes?.length ||
    essence?.heartNotes?.length ||
    essence?.baseNotes?.length ||
    essence?.intensity ||
    essence?.durationHours,
  );

  const handleFavorite = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      if (id) await toggleFavorite('essence', id);
    } catch {
      addToast('No pudimos guardar el favorito.', 'error');
    }
  };

  const handleShare = async () => {
    if (!essence) return;
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: essence.name, url }).catch(() => null);
    } else {
      await navigator.clipboard.writeText(url).catch(() => null);
      addToast('Enlace copiado.', 'success');
    }
  };

  const handleAdd = () => {
    if (!essence || !canAdd) return;
    addItem({
      id: essence.id,
      name: essence.name,
      productType: 'ESSENCE_CATALOG' as Product['productType'],
      price,
      active: true,
      stockUnits: 999,
      photoUrl: essence.photoUrl,
    } as Product, 1, { essenceId: essence.id, oz: effectiveOz });
    setAdded(true);
    addToast(`${essence.name} agregado al carrito.`, 'success');
    setTimeout(() => setAdded(false), 1600);
  };

  const handleWhatsApp = () => {
    if (!essence) return;
    window.open(productWhatsappUrl(essence.name, window.location.href), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className={styles.page}>
      <Seo
        title={essence ? `${essence.name} — esencia al granel | Variedades DANII` : 'Esencia | Variedades DANII'}
        description={essence?.description ?? 'Esencias preparadas en onzas en Armenia, Quindío.'}
        path={`/esencia/${id ?? ''}`}
        jsonLd={essence ? essenceJsonLd({
          name: essence.name,
          description: essence.description,
          photoUrl: essence.photoUrl,
          price: getEssencePrice(1, false),
          available: !outOfStock,
          url: `${BUSINESS.siteUrl}/esencia/${essence.id}`,
        }) : undefined}
      />
      <HomeTrustBar />
      <HomeHeader cartCount={cartItems.length} />

      {isLoading && (
        <main className={styles.main}>
          <div className={styles.grid}>
            <div className={styles.media} />
            <div>
              <div style={{ height: '2rem', background: '#eee5dc', borderRadius: '.5rem', width: '55%' }} />
              <div style={{ height: '1rem', background: '#eee5dc', marginTop: '1rem', width: '35%' }} />
            </div>
          </div>
        </main>
      )}

      {isError && (
        <main className={styles.main}>
          <div className={styles.section}>
            <h1 className={styles.title}>Esencia no disponible</h1>
            <p className={styles.description}>No pudimos cargar esta esencia. Vuelve al catálogo para intentarlo de nuevo.</p>
            <Link to="/catalogo?tipo=essence" className={styles.secondary}>Volver al catálogo</Link>
          </div>
        </main>
      )}

      {essence && !isLoading && !isError && (
        <main className={styles.main}>
          <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
            <Link to="/">Inicio</Link>
            <ChevronRight size={12} />
            <Link to="/catalogo">Catálogo</Link>
            <ChevronRight size={12} />
            <Link to="/catalogo?tipo=essence">Esencias</Link>
            <ChevronRight size={12} />
            <span>{essence.name}</span>
          </nav>

          <div className={styles.grid}>
            <div className={styles.media}>
              {essence.photoUrl ? <img src={getImageSrc(essence.photoUrl)} alt={essence.name} /> : null}
              <div className={styles.mediaActions}>
                <Link to="/catalogo?tipo=essence" className={styles.roundBtn} aria-label="Volver al catálogo">←</Link>
                <div style={{ display: 'flex', gap: '.45rem' }}>
                  <button type="button" className={styles.roundBtn} onClick={handleFavorite} aria-label={favorited ? 'Quitar de favoritos' : 'Guardar en favoritos'}>
                    <Heart size={17} fill={favorited ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button" className={styles.roundBtn} onClick={handleShare} aria-label="Compartir esencia"><Share2 size={17} /></button>
                </div>
              </div>
              {essence.freeShipping && <span className={styles.mediaNote}>Envío gratis en Armenia</span>}
            </div>

            <div className={styles.info}>
              <p className={styles.eyebrow}>{GENDER_LABELS[essence.gender ?? 'UNISEX'] ?? 'Perfumería'} · Esencia en onzas</p>
              <h1 className={styles.title}>{essence.name}</h1>
              <p className={styles.meta}>
                {essence.olfactiveFamily && <><span>{essence.olfactiveFamily.name}</span><span>·</span></>}
                {essence.house && <><span>{essence.house.name}</span><span>·</span></>}
                {essence.inspirationBrand && <span>Inspirado en {essence.inspirationBrand}</span>}
              </p>
              <p className={styles.price}>Desde {formatCOP(getEssencePrice(1, false))} <span className={styles.priceUnit}>/oz</span></p>
              <p className={styles.stock}>
                <span className={`${styles.stockDot} ${outOfStock ? styles.stockOut : ''}`} />
                {outOfStock ? 'Agotado' : 'Disponible para preparar'}
              </p>
              {essence.description && <p className={styles.description}>{essence.description}</p>}

              <div className={styles.section}>
                <p className={styles.sectionTitle}>Elige tu presentación</p>
                <div className={styles.ozGrid}>
                  {[1, 2, 3].map((oz) => (
                    <button
                      type="button"
                      key={oz}
                      className={`${styles.ozOption} ${!useCustomOz && selectedOz === oz ? styles.ozOptionActive : ''}`}
                      onClick={() => { setSelectedOz(oz); setUseCustomOz(false); setCustomOz(''); }}
                    >
                      <span className={styles.ozValue}>{oz} oz</span>
                      <span className={styles.ozPrice}>{formatCOP(getEssencePrice(oz, false))}</span>
                    </button>
                  ))}
                </div>
                <div className={styles.ozCustom}>
                  <input
                    className={styles.ozInput}
                    type="number"
                    min={1}
                    step={1}
                    value={customOz}
                    onChange={(event) => { setCustomOz(event.target.value); setUseCustomOz(true); }}
                    placeholder="Otra"
                    aria-label="Cantidad personalizada en onzas"
                  />
                  <span className={styles.ozHint}>onzas · {effectiveOz > 0 ? `${effectiveOz} oz` : 'ingresa una cantidad'}</span>
                </div>
                <div className={styles.summary}>
                  <div className={styles.summaryRow}><span>Esencia {effectiveOz || 0} oz</span><span>{formatCOP(price)}</span></div>
                  <div className={`${styles.summaryRow} ${styles.summaryTotal}`}><span>Total</span><span>{formatCOP(price)}</span></div>
                </div>
              </div>

              <button type="button" className={styles.primary} disabled={!canAdd} onClick={handleAdd}>
                <ShoppingBag size={16} /> {outOfStock ? 'Agotado' : added ? 'Agregado al carrito' : 'Agregar al carrito'}
              </button>
              <button type="button" className={styles.secondary} onClick={handleWhatsApp}>
                <MessageCircle size={15} /> Consultar por WhatsApp
              </button>

              <div className={styles.trust}>
                <span><ShoppingBag size={12} /> Preparamos al momento</span>
                <span><MessageCircle size={12} /> Asesoría real</span>
                <span><span style={{ color: '#c99a3e' }}>●</span> Nequi / Bre-B</span>
              </div>
            </div>
          </div>

          {hasScent && (
            <section className={styles.details}>
              <ScentProfile
                topNotes={essence.topNotes}
                heartNotes={essence.heartNotes}
                baseNotes={essence.baseNotes}
                intensity={essence.intensity}
                durationHours={essence.durationHours}
              />
            </section>
          )}

          <section className={styles.details} aria-label="Información de la esencia">
            {essence.description && (
              <details className={styles.accordion} open>
                <summary>Descripción</summary>
                <p className={styles.accordionBody}>{essence.description}</p>
              </details>
            )}
            <details className={styles.accordion}>
              <summary>Entrega y pagos</summary>
              <p className={styles.accordionBody}>Domicilio en Armenia por $5.000. Envío gratis cuando el pedido incluye un producto elegible. También puedes recoger en tienda. Pagos web con Nequi o Bre-B.</p>
            </details>
            <details className={styles.accordion}>
              <summary>¿Cómo elegir mi aroma?</summary>
              <p className={styles.accordionBody}>Te asesoramos por WhatsApp según la familia olfativa, la ocasión y la intensidad que buscas.</p>
            </details>
          </section>

          {related.length > 0 && (
            <section className={styles.related} aria-labelledby="related-essences-title">
              <div className={styles.relatedHeader}>
                <h2 id="related-essences-title" className={styles.relatedTitle}>De la misma familia</h2>
                <Link to="/catalogo?tipo=essence" className={styles.secondary} style={{ margin: 0, width: 'auto', padding: '0 .8rem', minHeight: '2.2rem' }}>Ver más</Link>
              </div>
              <div className={styles.relatedGrid}>
                {related.map((entry) => <CatalogCard key={entry.id} item={entry} />)}
              </div>
            </section>
          )}
        </main>
      )}

      {essence && (
        <div className={styles.stickyBar}>
          <div className={styles.stickyInner}>
            <span className={styles.stickyPrice}>{formatCOP(price)}</span>
            <button type="button" className={styles.stickyButton} onClick={handleAdd} disabled={!canAdd}>
              {outOfStock ? 'Agotado' : 'Agregar'}
            </button>
          </div>
        </div>
      )}

      <StoreFooter />
      <FloatingWhatsApp />
      <BottomTabBar />
    </div>
  );
}
