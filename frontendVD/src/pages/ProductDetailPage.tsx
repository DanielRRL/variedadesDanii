import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Heart, MessageCircle, Minus, Plus, Share2, ShoppingBag } from 'lucide-react';
import { getProductById, getProducts } from '../services/api';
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
import { productJsonLd } from '../utils/structuredData';
import { formatCOP } from '../utils/format';
import { getImageSrc } from '../utils/imageUtils';
import { BUSINESS, productWhatsappUrl } from '../config/business';
import type { Product } from '../types';
import type { CatalogEntry } from '../types/catalog';
import styles from './ProductPage.module.css';

const TYPE_LABELS: Record<string, string> = {
  LOTION: 'Loción',
  CREAM: 'Crema',
  SHAMPOO: 'Shampoo',
  MAKEUP: 'Maquillaje',
  SPLASH: 'Splash',
  ACCESSORY: 'Accesorio',
  ESSENCE_CATALOG: 'Esencia',
};

const TYPE_ROUTES: Record<string, string> = {
  LOTION: 'lotion',
  CREAM: 'cream',
  SHAMPOO: 'shampoo',
  MAKEUP: 'makeup',
  SPLASH: 'splash',
  ACCESSORY: 'accessory',
};

const GENDER_LABELS: Record<string, string> = {
  MUJER: 'Mujer',
  HOMBRE: 'Hombre',
  UNISEX: 'Unisex',
};

const MAX_QTY = 10;

function parseProducts(data: unknown): Product[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && 'data' in data) {
    const inner = (data as Record<string, unknown>).data;
    if (Array.isArray(inner)) return inner as Product[];
    if (inner && typeof inner === 'object' && Array.isArray((inner as Record<string, unknown>).products)) {
      return (inner as Record<string, unknown>).products as Product[];
    }
  }
  return [];
}

function toEntry(product: Product): CatalogEntry {
  return {
    id: product.id,
    kind: 'PRODUCT',
    name: product.name,
    productType: product.productType,
    gender: product.gender,
    price: product.price,
    stock: product.stockUnits,
    freeShipping: Boolean(product.freeShipping),
    photoUrl: product.photoUrl,
    brand: product.brand ?? null,
    family: product.olfactiveFamily?.name ?? null,
    familyTags: product.olfactiveFamily ? [product.olfactiveFamily.name] : [],
    createdAt: product.createdAt,
  };
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const cartItems = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isFavorited = useFavoriteStore((state) => state.isFavorited);
  const toggleFavorite = useFavoriteStore((state) => state.toggle);
  const addToast = useToastStore((state) => state.addToast);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [prevId, setPrevId] = useState(id);

  if (id !== prevId) {
    setPrevId(id);
    setQuantity(1);
    setAdded(false);
  }

  const { data: productRes, isLoading, isError } = useQuery({
    queryKey: ['product', id],
    queryFn: () => getProductById(id!),
    enabled: Boolean(id),
    staleTime: 2 * 60_000,
  });
  const product: Product | null = productRes?.data ?? null;

  const { data: productsRes } = useQuery({
    queryKey: ['products', 'related'],
    queryFn: getProducts,
    staleTime: 2 * 60_000,
  });
  const related = useMemo(() => {
    if (!product) return [];
    return parseProducts(productsRes?.data ?? productsRes)
      .filter((item) => item.active && item.id !== product.id && item.productType === product.productType)
      .map(toEntry)
      .slice(0, 4);
  }, [product, productsRes]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const outOfStock = !product || product.stockUnits <= 0;
  const lowStock = Boolean(product && product.stockUnits > 0 && product.stockUnits <= 5);
  const maxAllowed = product ? Math.min(product.stockUnits, MAX_QTY) : 1;
  const favorited = id ? isFavorited('product', id) : false;
  const lineTotal = product ? product.price * quantity : 0;
  const typeLabel = product ? TYPE_LABELS[product.productType] ?? product.productType : 'Producto';
  const typeRoute = product ? TYPE_ROUTES[product.productType] : undefined;
  const hasScent = Boolean(
    product?.topNotes?.length ||
    product?.heartNotes?.length ||
    product?.baseNotes?.length ||
    product?.intensity ||
    product?.durationHours,
  );

  const handleFavorite = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      if (id) await toggleFavorite('product', id);
    } catch {
      addToast('No pudimos guardar el favorito.', 'error');
    }
  };

  const handleShare = async () => {
    if (!product) return;
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product.name, url }).catch(() => null);
    } else {
      await navigator.clipboard.writeText(url).catch(() => null);
      addToast('Enlace copiado.', 'success');
    }
  };

  const handleAdd = () => {
    if (!product || outOfStock) return;
    addItem(product, quantity);
    setAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setAdded(false), 1600);
    addToast(`${product.name} agregado al carrito.`, 'success');
  };

  const handleWhatsApp = () => {
    if (!product) return;
    window.open(productWhatsappUrl(product.name, window.location.href), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className={styles.page}>
      <Seo
        title={product ? `${product.name} | Variedades DANII` : 'Producto | Variedades DANII'}
        description={product?.description ?? 'Conoce este producto de Variedades DANII en Armenia, Quindío.'}
        path={`/productos/${id ?? ''}`}
        jsonLd={product ? productJsonLd({
          name: product.name,
          description: product.description,
          photoUrl: product.photoUrl,
          price: product.price,
          stockUnits: product.stockUnits,
          url: `${BUSINESS.siteUrl}/productos/${product.id}`,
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
              <div style={{ height: '8rem', background: '#eee5dc', marginTop: '2rem', borderRadius: '.8rem' }} />
            </div>
          </div>
        </main>
      )}

      {isError && (
        <main className={styles.main}>
          <div className={styles.section}>
            <h1 className={styles.title}>Producto no disponible</h1>
            <p className={styles.description}>No pudimos cargar este producto. Vuelve al catálogo para intentarlo de nuevo.</p>
            <Link to="/catalogo" className={styles.secondary}>Volver al catálogo</Link>
          </div>
        </main>
      )}

      {product && !isLoading && !isError && (
        <main className={styles.main}>
          <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
            <Link to="/">Inicio</Link>
            <ChevronRight size={12} />
            <Link to="/catalogo">Catálogo</Link>
            {typeRoute && <><ChevronRight size={12} /><Link to={`/catalogo?tipo=${typeRoute}`}>{typeLabel}</Link></>}
            <ChevronRight size={12} />
            <span>{product.name}</span>
          </nav>

          <div className={styles.grid}>
            <div className={styles.media}>
              {product.photoUrl ? (
                <img src={getImageSrc(product.photoUrl)} alt={product.name} />
              ) : null}
              <div className={styles.mediaActions}>
                <Link to="/catalogo" className={styles.roundBtn} aria-label="Volver al catálogo">←</Link>
                <div style={{ display: 'flex', gap: '.45rem' }}>
                  <button type="button" className={styles.roundBtn} onClick={handleFavorite} aria-label={favorited ? 'Quitar de favoritos' : 'Guardar en favoritos'}>
                    <Heart size={17} fill={favorited ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button" className={styles.roundBtn} onClick={handleShare} aria-label="Compartir producto">
                    <Share2 size={17} />
                  </button>
                </div>
              </div>
              {product.freeShipping && <span className={styles.mediaNote}>Envío gratis en Armenia</span>}
            </div>

            <div className={styles.info}>
              {product.brand && <p className={styles.eyebrow}>{product.brand}</p>}
              <h1 className={styles.title}>{product.name}</h1>
              <p className={styles.meta}>
                <span>{typeLabel}</span>
                <span>·</span>
                <span>{GENDER_LABELS[product.gender] ?? product.gender}</span>
                {product.olfactiveFamily && <><span>·</span><span>{product.olfactiveFamily.name}</span></>}
                {product.mlQuantity ? <><span>·</span><span>{product.mlQuantity} ml</span></> : null}
              </p>
              <p className={styles.price}>{formatCOP(product.price)}</p>
              <p className={styles.stock}>
                <span className={`${styles.stockDot} ${lowStock ? styles.stockLow : ''} ${outOfStock ? styles.stockOut : ''}`} />
                {outOfStock ? 'Agotado' : lowStock ? `Quedan ${product.stockUnits} unidades` : 'Disponible'}
              </p>
              {product.description && <p className={styles.description}>{product.description}</p>}

              <div className={styles.section}>
                <p className={styles.sectionTitle}>Cantidad</p>
                <div className={styles.quantity}>
                  <button type="button" className={styles.quantityBtn} disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Reducir cantidad"><Minus size={15} /></button>
                  <span className={styles.quantityValue}>{quantity}</span>
                  <button type="button" className={styles.quantityBtn} disabled={quantity >= maxAllowed} onClick={() => setQuantity((value) => Math.min(maxAllowed, value + 1))} aria-label="Aumentar cantidad"><Plus size={15} /></button>
                </div>
              </div>

              <button type="button" className={styles.primary} disabled={outOfStock} onClick={handleAdd}>
                <ShoppingBag size={16} /> {outOfStock ? 'Agotado' : added ? 'Agregado al carrito' : `Agregar al carrito — ${formatCOP(lineTotal)}`}
              </button>
              <button type="button" className={styles.secondary} onClick={handleWhatsApp}>
                <MessageCircle size={15} /> Consultar disponibilidad por WhatsApp
              </button>

              <div className={styles.trust}>
                <span><ShoppingBag size={12} /> Recoge en Armenia</span>
                <span><MessageCircle size={12} /> Asesoría real</span>
                <span><span style={{ color: '#c99a3e' }}>●</span> Nequi / Bre-B</span>
              </div>
            </div>
          </div>

          {hasScent && (
            <section className={styles.details}>
              <ScentProfile
                topNotes={product.topNotes}
                heartNotes={product.heartNotes}
                baseNotes={product.baseNotes}
                intensity={product.intensity}
                durationHours={product.durationHours}
              />
            </section>
          )}

          <section className={styles.details} aria-label="Información del producto">
            {product.description && (
              <details className={styles.accordion} open>
                <summary>Descripción</summary>
                <p className={styles.accordionBody}>{product.description}</p>
              </details>
            )}
            <details className={styles.accordion}>
              <summary>Entrega y pagos</summary>
              <p className={styles.accordionBody}>Domicilio en Armenia por $5.000. Envío gratis cuando el pedido incluye un producto elegible. También puedes recoger en tienda. Pagos web con Nequi o Bre-B.</p>
            </details>
            <details className={styles.accordion}>
              <summary>Asesoría</summary>
              <p className={styles.accordionBody}>¿Tienes dudas sobre este producto? Escríbenos por WhatsApp y te ayudamos a elegir.</p>
            </details>
          </section>

          {related.length > 0 && (
            <section className={styles.related} aria-labelledby="related-title">
              <div className={styles.relatedHeader}>
                <h2 id="related-title" className={styles.relatedTitle}>También te puede gustar</h2>
                <Link to={`/catalogo?tipo=${typeRoute ?? ''}`} className={styles.secondary} style={{ margin: 0, width: 'auto', padding: '0 .8rem', minHeight: '2.2rem' }}>Ver más</Link>
              </div>
              <div className={styles.relatedGrid}>
                {related.map((entry) => <CatalogCard key={entry.id} item={entry} />)}
              </div>
            </section>
          )}
        </main>
      )}

      {product && (
        <div className={styles.stickyBar}>
          <div className={styles.stickyInner}>
            <span className={styles.stickyPrice}>{formatCOP(lineTotal)}</span>
            <button type="button" className={styles.stickyButton} onClick={handleAdd} disabled={outOfStock}>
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
