/**
 * CatalogPage — Dual-mode product catalog.
 *
 * Modes:
 *  - Discovery (no search, no URL filter): horizontal rails by category + essences.
 *  - Results  (search active or ?tipo= in URL): filtered grid.
 *
 * URL query params: ?tipo=lotion|cream|shampoo|makeup|splash|accessory|essence
 *                   ?genero=mujer|hombre|unisex
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, X, ArrowLeft, ShoppingBag, Star, Crown, Trophy, LayoutGrid, Flower, Droplets, Container, Sparkles, Palette, Wind, Gem, Users, User, Venus } from 'lucide-react';
import { clsx } from 'clsx';
import '../css/CatalogPage.css';
import '../css/ProductRail.css';
import '../css/DiscoverySection.css';
import { getProducts, getEssences, getCurrentChallenge } from '../services/api';
import { queryKeys } from '../services/queryKeys';
import { useAuthStore } from '../stores/authStore';
import { useCartStore } from '../stores/cartStore';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import ProductCard from '../components/catalog/ProductCard';
import { EssenceCard } from '../components/catalog/EssenceCard';
import { CategoryGrid } from '../components/home/sections/CategoryGrid';
import { HorizontalCarousel, ProductRail, SkeletonRail } from '../components/product-rail';
import { EssenceRailCard } from '../components/product-rail/EssenceRailCard';
import { useDailyShuffled } from '../hooks/useSeededShuffle';
import { Seo } from '../components/seo/Seo';
import { useScrollReveal } from '../hooks/useScrollReveal';
import type { Product, Essence } from '../types';

const PAGE_SIZE = 10;

const TYPE_META: Record<string, { title: string; route: string; subtitle?: string }> = {
  LOTION_MUJER:  { title: 'Lociones Mujer',  route: '/catalogo?tipo=lotion&genero=mujer', subtitle: 'Fragancias femeninas' },
  LOTION_HOMBRE: { title: 'Lociones Hombre', route: '/catalogo?tipo=lotion&genero=hombre', subtitle: 'Fragancias masculinas' },
  CREAM:     { title: 'Cremas',      route: '/catalogo?tipo=cream' },
  SHAMPOO:   { title: 'Cabello',     route: '/catalogo?tipo=shampoo' },
  MAKEUP:    { title: 'Maquillaje',  route: '/catalogo?tipo=makeup' },
  SPLASH:    { title: 'Splash',      route: '/catalogo?tipo=splash' },
  ACCESSORY: { title: 'Accesorios',  route: '/catalogo?tipo=accessory' },
  NEW:       { title: 'Nuevos Ingresos', route: '/catalogo', subtitle: 'Lo más reciente' },
};

const CATEGORY_ORDER = ['LOTION_MUJER', 'LOTION_HOMBRE', 'CREAM', 'SHAMPOO', 'MAKEUP', 'SPLASH', 'ACCESSORY'];

const URL_TYPE_MAP: Record<string, string> = {
  lotion: 'LOTION', cream: 'CREAM', shampoo: 'SHAMPOO',
  makeup: 'MAKEUP', splash: 'SPLASH', accessory: 'ACCESSORY', essence: 'ESSENCE',
};

type ChipIcon = typeof LayoutGrid;

const TYPE_CHIPS: { value: string; label: string; icon: ChipIcon }[] = [
  { value: 'ALL', label: 'Todos', icon: LayoutGrid },
  { value: 'ESSENCE', label: 'Esencias', icon: Flower },
  { value: 'LOTION', label: 'Lociones', icon: Droplets },
  { value: 'CREAM', label: 'Cremas', icon: Container },
  { value: 'SHAMPOO', label: 'Shampoo', icon: Sparkles },
  { value: 'MAKEUP', label: 'Maquillaje', icon: Palette },
  { value: 'SPLASH', label: 'Splash', icon: Wind },
  { value: 'ACCESSORY', label: 'Accesorios', icon: Gem },
];

const GENDER_CHIPS: { value: string; label: string; icon: ChipIcon }[] = [
  { value: 'ALL', label: 'Todos', icon: Users },
  { value: 'MUJER', label: 'Mujer', icon: Venus },
  { value: 'HOMBRE', label: 'Hombre', icon: User },
  { value: 'UNISEX', label: 'Unisex', icon: Users },
];

function parseProducts(data: unknown): Product[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && 'data' in data) {
    const inner = (data as Record<string, unknown>).data;
    if (Array.isArray(inner)) return inner;
  }
  return [];
}

function parseEssences(data: unknown): Essence[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if (Array.isArray(d.essences)) return d.essences as Essence[];
    if (d.data && typeof d.data === 'object' && Array.isArray((d.data as Record<string, unknown>).essences)) {
      return (d.data as Record<string, unknown>).essences as Essence[];
    }
  }
  return [];
}

function sortProducts(list: Product[], orderBy: 'name' | 'price_asc' | 'price_desc'): Product[] {
  const inStock = list.filter((p) => p.stockUnits > 0);
  const outStock = list.filter((p) => p.stockUnits <= 0);
  const sorter =
    orderBy === 'price_asc'  ? (a: Product, b: Product) => a.price - b.price :
    orderBy === 'price_desc' ? (a: Product, b: Product) => b.price - a.price :
    (a: Product, b: Product) => a.name.localeCompare(b.name, 'es');
  return [...inStock.sort(sorter), ...outStock.sort(sorter)];
}

export default function CatalogPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const cartItems = useCartStore((s) => s.items);
  const cartCount = cartItems.length;
  const addRef = useScrollReveal();
  const level = user?.loyaltyAccount?.level;
  const initials = user?.name
    ? user.name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
    : '?';

  const urlTipo = searchParams.get('tipo');
  const urlGenero = searchParams.get('genero');
  const urlFamilia = searchParams.get('familia');
  const urlQuery = searchParams.get('q') ?? '';

  const [searchTerm, setSearchTerm] = useState(urlQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(urlQuery);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedGender, setSelectedGender] = useState('ALL');

  const isSearching = debouncedSearch.length > 0;
  const hasUrlFilter = urlTipo !== null || urlFamilia !== null || urlQuery.length > 0;
  const hasChipFilter = selectedType !== 'ALL' || selectedGender !== 'ALL';
  const urlFilterType = urlTipo ? (URL_TYPE_MAP[urlTipo] ?? null) : null;
  const effectiveType = urlFamilia ? 'ESSENCE' : (urlFilterType ?? (selectedType !== 'ALL' ? selectedType : null));
  const effectiveGender = urlGenero ? urlGenero.toUpperCase() : (selectedGender !== 'ALL' ? selectedGender : null);
  const isGridMode = isSearching || hasUrlFilter || hasChipFilter;

  const activeFilterLabel = (() => {
    if (urlFamilia) return urlFamilia;
    if (effectiveType === 'ESSENCE') return 'Esencias';
    if (effectiveType && TYPE_META[effectiveType]) return TYPE_META[effectiveType].title;
    if (effectiveGender) {
      const chip = GENDER_CHIPS.find((c) => c.value === effectiveGender);
      return chip?.label ?? effectiveGender;
    }
    return null;
  })();

  const clearFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedType('ALL');
    setSelectedGender('ALL');
    setSearchParams({}, { replace: true });
    setVisibleCount(PAGE_SIZE);
  };

  const [placeholderText, setPlaceholderText] = useState('Buscar fragancias...');
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (searchTerm) return;
    const texts = ['Buscar fragancias...', '¿Chanel o Dior?', 'Encuentra tu esencia ideal...', 'Lociones, cremas y más...'];
    let i = 0;
    const id = setInterval(() => { i = (i + 1) % texts.length; setPlaceholderText(texts[i]); }, 3000);
    return () => clearInterval(id);
  }, [searchTerm]);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setVisibleCount(PAGE_SIZE);
      if (value && urlTipo) setSearchParams({}, { replace: true });
    }, 500);
  };
  useEffect(() => () => clearTimeout(searchTimerRef.current), []);

  // ── Data ──────────────────────────────────────────────────────────────────
  const { data: productsRes, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.products,
    queryFn: getProducts,
    staleTime: 2 * 60 * 1000,
  });

  const allProducts: Product[] = useMemo(() => {
    return parseProducts(productsRes?.data ?? productsRes).filter((p) => p.active);
  }, [productsRes]);

  const { data: essencesRes, isLoading: essLoading, isError: essError, refetch: retryEssences } = useQuery({
    queryKey: queryKeys.essences,
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 2 * 60 * 1000,
  });

  const allEssences: Essence[] = useMemo(() => {
    const raw = parseEssences(essencesRes?.data ?? essencesRes);
    return raw.filter((e) => e.active !== false && (e as unknown as Record<string, unknown>).isActive !== false);
  }, [essencesRes]);

  const { data: challengeRes } = useQuery({
    queryKey: queryKeys.challenge,
    queryFn: getCurrentChallenge,
    staleTime: 5 * 60 * 1000,
    enabled: isAuthenticated,
  });

  const challenge = useMemo(() => {
    const body = challengeRes?.data;
    if (body?.challenge) {
      return { ...body.challenge, myProgress: body.progress ?? undefined };
    }
    if (body && typeof body === 'object' && 'id' in body) return body;
    return null;
  }, [challengeRes]);

  // ── Computed: grouped for rails ──────────────────────────────────────────
  const productsByType = useMemo(() => {
    const map: Record<string, Product[]> = {};
    for (const type of CATEGORY_ORDER) map[type] = [];
    for (const p of allProducts) {
      if (p.productType === 'LOTION') {
        if (p.gender === 'HOMBRE') {
          map['LOTION_HOMBRE'].push(p);
        } else if (p.gender === 'MUJER') {
          map['LOTION_MUJER'].push(p);
        } else {
          // Unisex se muestra en ambas categorías para no ocultarlo.
          map['LOTION_MUJER'].push(p);
          map['LOTION_HOMBRE'].push(p);
        }
      } else if (map[p.productType]) {
        map[p.productType].push(p);
      }
    }
    return map;
  }, [allProducts]);

  const newArrivals = useMemo(
    () => allProducts.filter((p) => p.stockUnits > 0).slice(0, 10),
    [allProducts],
  );

  // ── Computed: filtered for grid ──────────────────────────────────────────
  const filteredProducts = useMemo(() => {
    let list = allProducts;

    if (effectiveType && effectiveType !== 'ESSENCE') {
      list = list.filter((p) => p.productType === effectiveType);
    }
    if (effectiveGender) {
      list = list.filter((p) => p.gender === effectiveGender);
    }
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || (p.description?.toLowerCase().includes(q)));
    }

    return sortProducts(list, 'name');
  }, [allProducts, effectiveType, effectiveGender, debouncedSearch]);

  const filteredEssences = useMemo(() => {
    let list = allEssences;

    if (effectiveGender) {
      list = list.filter((e) => e.gender === effectiveGender);
    }
    if (urlFamilia) {
      const family = urlFamilia.toLowerCase();
      list = list.filter((e) =>
        e.olfactiveFamily?.name?.toLowerCase() === family ||
        e.olfactiveTags?.some((tag) => tag.name.toLowerCase() === family),
      );
    }
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter((e) =>
        e.name.toLowerCase().includes(q) ||
        (e.inspirationBrand?.toLowerCase().includes(q)) ||
        (e.olfactiveFamily?.name?.toLowerCase().includes(q)) ||
        (e.house?.name?.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [allEssences, effectiveGender, urlFamilia, debouncedSearch]);

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProducts.length;
  const remaining = filteredProducts.length - visibleCount;
  const resultCount = effectiveType === 'ESSENCE'
    ? filteredEssences.length
    : effectiveType
      ? filteredProducts.length
      : filteredProducts.length + filteredEssences.length;

  const inStockCount = useMemo(() => visibleProducts.filter((p) => p.stockUnits > 0).length, [visibleProducts]);

  return (
    <div className="catalog-page" style={{ background: '#FAFAFA', paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))' }}>
      <Seo
        title={
          activeFilterLabel
            ? `${activeFilterLabel} | Catálogo Variedades DANII`
            : 'Catálogo de perfumes, lociones y esencias | Variedades DANII'
        }
        description="Explora esencias inspiradas en las mejores marcas, lociones, cremas, maquillaje y accesorios. Precios al granel en Armenia, Quindío."
        path={location.pathname + location.search}
      />
      <h1 className="sr-only">
        Catálogo de perfumes, lociones, esencias y productos de belleza
      </h1>
      {/* ── Background blobs ──────────────────────────────────────────────── */}
      <div className="catalog-bg-decor" aria-hidden="true">
        <div className="catalog-blob catalog-blob--1" />
        <div className="catalog-blob catalog-blob--2" />
        <div className="catalog-blob catalog-blob--3" />
      </div>

      {/* ── Topbar ────────────────────────────────────────────────────────── */}
      <header className="catalog-topbar">
        <button onClick={() => navigate(-1)} className="catalog-topbar__back-btn" aria-label="Volver">
          <ArrowLeft size={20} strokeWidth={2} className="text-text-primary" />
        </button>
        <div className="catalog-topbar__section-title"><span>CATÁLOGO</span></div>
        <div className="catalog-topbar__actions">
          <button onClick={() => navigate('/carrito')} className="catalog-topbar__cart-btn" aria-label={`Carrito, ${cartCount} ${cartCount === 1 ? 'producto' : 'productos'}`}>
            <ShoppingBag size={20} className="text-text-primary" strokeWidth={1.8} />
            {cartCount > 0 && <span className="catalog-topbar__cart-badge" key={cartCount}>{cartCount > 9 ? '9+' : cartCount}</span>}
          </button>
          {user ? (
            <button onClick={() => navigate('/perfil')} className="catalog-topbar__avatar" aria-label="Perfil">
              <span className={clsx('catalog-topbar__avatar-initials', level === 'VIP' || level === 'ELITE' ? 'text-brand-gold' : 'text-brand-pink')}>{initials}</span>
              {(level === 'VIP' || level === 'ELITE') && <span className="catalog-topbar__loyalty-badge"><Crown size={9} className="text-surface" strokeWidth={2.5} /></span>}
              {level === 'PREFERRED' && <span className="catalog-topbar__loyalty-badge"><Star size={9} className="text-surface" strokeWidth={2.5} /></span>}
            </button>
          ) : (
            <button onClick={() => navigate('/perfil')} className="catalog-topbar__avatar" aria-label="Iniciar sesión">
              <span className="catalog-topbar__avatar-initials text-muted">?</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Search bar (sticky) ───────────────────────────────────────────── */}
      <div className="catalog-search-bar-wrapper sticky z-20">
        <div className={clsx('catalog-search__wrapper', isFocused && 'catalog-search__wrapper--focused')} role="search">
          <span className="pl-4 flex items-center pointer-events-none"><Search size={16} className="catalog-search__icon" strokeWidth={2.2} /></span>
          <input
            type="search" value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => setIsFocused(true)} onBlur={() => setIsFocused(false)}
            placeholder={placeholderText}
            className="catalog-search__input" aria-label="Buscar productos"
          />
          {!searchTerm && !isFocused && <kbd className="catalog-search__kbd"><span className="catalog-search__kbd-key catalog-search__kbd-key--desktop">Ctrl</span><span className="catalog-search__kbd-key">K</span></kbd>}
          {searchTerm && <button onClick={() => { setSearchTerm(''); setDebouncedSearch(''); }} className="catalog-search__clear" aria-label="Limpiar búsqueda"><X size={14} strokeWidth={2} /></button>}
        </div>
      </div>

      {/* ── Filter chips ───────────────────────────────────────────────── */}
      <div className="catalog-filters-bar px-4">
        <div className="catalog-filters-scroll">
          <div className="catalog-filters-wrapper" role="listbox" aria-label="Filtrar por tipo de producto">
            {TYPE_CHIPS.map((chip) => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.value}
                  onClick={() => { setSelectedType(chip.value); setVisibleCount(PAGE_SIZE); if (urlTipo && chip.value === 'ALL') setSearchParams({}, { replace: true }); }}
                  className={clsx('catalog-chip', (effectiveType === chip.value || (chip.value === 'ALL' && !effectiveType)) && 'catalog-chip--active')}
                  role="option"
                  aria-selected={effectiveType === chip.value}
                >
                  <Icon size={14} strokeWidth={1.8} />
                  {chip.label}
                </button>
              );
            })}

            <span className="catalog-chip__separator" aria-hidden="true" />
            {GENDER_CHIPS.filter((c) => c.value !== 'ALL').map((chip) => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.value}
                  onClick={() => { setSelectedGender(chip.value); setVisibleCount(PAGE_SIZE); }}
                  className={clsx('catalog-chip', effectiveGender === chip.value && 'catalog-chip--active')}
                  role="option"
                  aria-selected={effectiveGender === chip.value}
                >
                  <Icon size={14} strokeWidth={1.8} />
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="catalog-content">
        {/* ═══════════════════════════════════════════════════════════════════
            MODE: GRID (search or URL filter active)
            ═══════════════════════════════════════════════════════════════ */}
        {isGridMode && (
          <>
            {/* Active filter badge */}
            <div className="px-4 mb-4 flex items-center justify-between">
              {activeFilterLabel && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-pink">{activeFilterLabel}</span>
                  <span className="text-xs text-muted">{resultCount} resultados</span>
                </div>
              )}
              <button onClick={clearFilters} className="flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline">
                Volver al catálogo
              </button>
            </div>

            {/* Essences grid */}
            {(effectiveType === 'ESSENCE' || !effectiveType) && (
              <>
                {essLoading && (
                  <div className="catalog-grid">
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className="catalog-skeleton" style={{ height: '17rem' }} />)}
                  </div>
                )}
                {essError && (
                  <div className="flex flex-col items-center gap-3 py-10 text-center catalog-error">
                    <p className="text-sm text-muted">No pudimos cargar las esencias.</p>
                    <button onClick={() => retryEssences()} className="catalog-retry-btn flex items-center gap-1.5"><RefreshCwIcon size={14} />Reintentar</button>
                  </div>
                )}
                {!essLoading && !essError && filteredEssences.length > 0 && (
                  <div className="catalog-grid">{filteredEssences.map((e) => <EssenceCard key={e.id} essence={e} onPress={() => navigate(`/esencia/${e.id}`)} />)}</div>
                )}
                {!essLoading && !essError && filteredEssences.length === 0 && urlFilterType === 'ESSENCE' && (
                  <div className="catalog-empty py-10">
                    <p className="text-sm text-muted">No hay esencias disponibles.</p>
                    <button onClick={clearFilters} className="catalog-retry-btn mt-3">Volver al catálogo</button>
                  </div>
                )}
              </>
            )}

            {/* Products grid */}
            {effectiveType !== 'ESSENCE' && (
              <>
                {isLoading && (
                  <div className="catalog-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="catalog-skeleton" style={{ height: '13.5rem' }} />)}</div>
                )}
                {isError && (
                  <div className="flex flex-col items-center gap-3 py-10 text-center catalog-error">
                    <p className="text-sm text-muted">No pudimos cargar los productos.</p>
                    <button onClick={() => refetch()} className="catalog-retry-btn flex items-center gap-1.5"><RefreshCwIcon size={14} />Reintentar</button>
                  </div>
                )}
                {!isLoading && !isError && visibleProducts.length > 0 && (
                  <div className="catalog-grid">
                    {visibleProducts.map((product, idx) => (
                      <div key={product.id}>
                        {idx === inStockCount && inStockCount > 0 && inStockCount < visibleProducts.length && (
                          <div className="catalog-stock-divider">Agotados</div>
                        )}
                        <ProductCard product={product} />
                      </div>
                    ))}
                  </div>
                )}
                {!isLoading && !isError && visibleProducts.length === 0 && (
                  <div className="catalog-empty py-10">
                    <p className="text-sm text-muted">No encontramos productos con esos filtros.</p>
                    <button onClick={clearFilters} className="catalog-retry-btn mt-3">Volver al catálogo</button>
                  </div>
                )}

                {!isLoading && !isError && hasMore && (
                  <button onClick={() => setVisibleCount((c) => c + PAGE_SIZE)} className="catalog-load-more mt-6">
                    Ver {Math.min(PAGE_SIZE, remaining)} más ({remaining} restante{remaining !== 1 ? 's' : ''})
                  </button>
                )}
              </>
            )}
          </>
        )}

        {/* ═══════════════════════════════════════════════════════════════════
            MODE: RAILS (discovery — no search, no URL filter)
            ═══════════════════════════════════════════════════════════════════ */}
        {!isGridMode && (
          <>
            {isLoading && (
              <div className="space-y-2 px-4 sm:px-6">
                {Array.from({ length: 4 }).map((_, i) => <SkeletonRail key={i} />)}
              </div>
            )}

            {isError && (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-muted">No pudimos cargar los productos.</p>
                <button onClick={() => refetch()} className="px-5 py-2 bg-brand-pink text-white text-sm font-medium rounded-full">Reintentar</button>
              </div>
            )}

            {!isLoading && !isError && (
              <>
                {/* Nuevos Ingresos rail */}
                {newArrivals.length > 0 && (
                  <div ref={addRef} className="ds-reveal">
                    <ProductRail
                      title="Nuevos Ingresos"
                      subtitle="Lo más reciente"
                      products={newArrivals}
                      seedKey="catalog-new"
                      maxCards={10}
                      viewAllTo="/catalogo"
                    />
                  </div>
                )}

                {/* Category navigation */}
                <div ref={addRef} className="ds-reveal px-4 sm:px-6 mb-4">
                  <CategoryGrid productsByType={productsByType} />
                </div>

                {/* Essences rail */}
                {allEssences.length > 0 && (
                  <div ref={addRef} className="ds-reveal">
                    <section className="product-rail space-y-3" aria-labelledby="rail-essences">
                      <div className="product-rail__header px-4 sm:px-6">
                        <div>
                          <p className="product-rail__subtitle">Perfumería</p>
                          <h2 id="rail-essences" className="product-rail__title">Esencias</h2>
                        </div>
                        <a href="/catalogo?tipo=essence" className="product-rail__link" onClick={(e) => { e.preventDefault(); navigate('/catalogo?tipo=essence'); }}>
                          Ver todo <ChevronRightIcon size={16} />
                        </a>
                      </div>
                      <HorizontalCarousel cardWidth={204} gap={16}>
                        <EssencesRailSecs secs={allEssences} />
                      </HorizontalCarousel>
                    </section>
                  </div>
                )}

                {/* Product rails by type */}
                {CATEGORY_ORDER.filter((t) => productsByType[t].length > 0).map((type) => (
                  <div key={type} ref={addRef} className="ds-reveal">
                    <ProductRail
                      title={TYPE_META[type].title}
                      subtitle={TYPE_META[type].subtitle}
                      products={productsByType[type]}
                      seedKey={`catalog-${type}`}
                      maxCards={10}
                      viewAllTo={TYPE_META[type].route}
                    />
                  </div>
                ))}
              </>
            )}
          </>
        )}

        {/* ── Challenge teaser ─────────────────────────────────────────── */}
        {challenge && challenge.active && (
          <div onClick={() => navigate('/juegos')} className="catalog-challenge p-4 mt-4 mx-4" role="link" aria-label="Ir a juegos — desafío semanal">
            <div className="flex items-center gap-3">
              <div className="catalog-challenge__icon"><Trophy size={22} className="text-brand-gold" strokeWidth={1.8} /></div>
              <div className="flex-1 min-w-0">
                <p className="font-heading font-semibold text-sm text-text-primary truncate">Desafío semanal</p>
                <p className="font-body text-[12px] text-muted line-clamp-1">{challenge.description}</p>
              </div>
              <span className="catalog-challenge__reward flex-none">+{challenge.gramReward}g</span>
            </div>
            {challenge.myProgress && (
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-body text-[11px] text-muted">{challenge.myProgress.purchasesCount} / {challenge.requiredPurchases} compras</span>
                  {challenge.myProgress.completed && <span className="font-body text-[11px] font-semibold text-emerald-500">¡Completado!</span>}
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(249,168,37,0.2)' }}>
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (challenge.myProgress.purchasesCount / challenge.requiredPurchases) * 100)}%`, background: 'linear-gradient(90deg, #F9A825, #F57F17)' }} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <BottomTabBar />
    </div>
  );
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function EssencesRailSecs({ secs }: { secs: Essence[] }) {
  const shuffled = useDailyShuffled(secs, 'catalog-essences', 10);
  return (
    <>
      {shuffled.map((essence) => (
        <div key={essence.id} className="shrink-0 snap-start" style={{ width: 204 }}>
          <EssenceRailCard essence={essence} />
        </div>
      ))}
    </>
  );
}

function ChevronRightIcon({ size }: { size: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function RefreshCwIcon({ size }: { size: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="1 4 1 10 7 10" /><polyline points="23 20 23 14 17 14" /><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.64 4.36A9 9 0 0 1 3.51 15" />
    </svg>
  );
}
