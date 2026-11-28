import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { getProducts, getEssences } from '../services/api';
import { queryKeys } from '../services/queryKeys';
import { useCartStore } from '../stores/cartStore';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { StoreFooter } from '../components/layout/StoreFooter';
import { FloatingWhatsApp } from '../components/layout/FloatingWhatsApp';
import { HomeTrustBar } from '../components/home/HomeTrustBar';
import { HomeHeader } from '../components/home/HomeHeader';
import { CatalogCard } from '../components/catalog/CatalogCard';
import { Seo } from '../components/seo/Seo';
import type { Essence, Product } from '../types';
import type { CatalogEntry } from '../types/catalog';
import { getEssencePrice } from '../utils/priceCalculator';
import styles from './CatalogPage.module.css';

const PAGE_SIZE = 24;

const TYPE_LABELS: Record<string, string> = {
  LOTION: 'Lociones',
  CREAM: 'Cremas',
  SHAMPOO: 'Shampoo',
  MAKEUP: 'Maquillaje',
  SPLASH: 'Splash',
  ACCESSORY: 'Accesorios',
  ESSENCE: 'Esencias',
};

const GENDER_LABELS: Record<string, string> = {
  MUJER: 'Mujer',
  HOMBRE: 'Hombre',
  UNISEX: 'Unisex',
};

const PRICE_OPTIONS = [
  { value: '0-20000', label: 'Menos de $20.000' },
  { value: '20000-30000', label: '$20.000 – $30.000' },
  { value: '30000-50000', label: '$30.000 – $50.000' },
  { value: '50000-999999', label: 'Más de $50.000' },
];

const SORT_OPTIONS = [
  { value: 'relevancia', label: 'Relevancia' },
  { value: 'nuevos', label: 'Novedades' },
  { value: 'precio-asc', label: 'Precio: menor a mayor' },
  { value: 'precio-desc', label: 'Precio: mayor a menor' },
  { value: 'nombre', label: 'Nombre A–Z' },
];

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

function paramValues(params: URLSearchParams, key: string): string[] {
  return (params.get(key) ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

function isInPriceRange(price: number, ranges: string[]): boolean {
  if (ranges.length === 0) return true;
  return ranges.some((range) => {
    const [min, max] = range.split('-').map(Number);
    return Number.isFinite(min) && Number.isFinite(max) && price >= min && price < max;
  });
}

function FilterGroup({
  title,
  options,
  selected,
  onToggle,
  defaultOpen = false,
}: {
  title: string;
  options: Array<{ value: string; label: string; count: number }>;
  selected: string[];
  onToggle: (value: string) => void;
  defaultOpen?: boolean;
}) {
  if (options.length === 0) return null;
  return (
    <details className={styles.filterGroup} open={defaultOpen}>
      <summary>{title}</summary>
      <div className={styles.filterOptions}>
        {options.map((option) => (
          <label key={option.value} className={styles.check}>
            <input
              type="checkbox"
              checked={selected.includes(option.value)}
              onChange={() => onToggle(option.value)}
            />
            <span>{option.label}</span>
            <span className={styles.optionCount}>{option.count}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const cartItems = useCartStore((state) => state.items);
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') ?? '');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedTypes = paramValues(searchParams, 'tipo');
  const selectedGenders = paramValues(searchParams, 'genero');
  const selectedBrands = paramValues(searchParams, 'marca');
  const selectedFamilies = paramValues(searchParams, 'familia');
  const selectedPrices = paramValues(searchParams, 'precio');
  const freeShippingOnly = searchParams.get('envio') === 'gratis';
  const availableOnly = searchParams.get('disponible') === '1';
  const sort = searchParams.get('orden') ?? 'relevancia';
  const queryFromUrl = searchParams.get('q') ?? '';

  const { data: productsData, isLoading: productsLoading, isError: productsError } = useQuery({
    queryKey: queryKeys.products,
    queryFn: getProducts,
    staleTime: 2 * 60 * 1000,
  });
  const { data: essencesData, isLoading: essencesLoading, isError: essencesError } = useQuery({
    queryKey: queryKeys.essences,
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 2 * 60 * 1000,
  });

  const products = useMemo(
    () => parseProducts(productsData?.data ?? productsData).filter((product) => product.active),
    [productsData],
  );
  const essences = useMemo(
    () => parseEssences(essencesData?.data ?? essencesData).filter((essence) => essence.active !== false),
    [essencesData],
  );

  const entries = useMemo<CatalogEntry[]>(() => {
    const productEntries = products.map((product) => ({
      id: product.id,
      kind: 'PRODUCT' as const,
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
    }));
    const essenceEntries = essences.map((essence) => ({
      id: essence.id,
      kind: 'ESSENCE' as const,
      name: essence.name,
      productType: 'ESSENCE',
      gender: essence.gender ?? 'UNISEX',
      price: getEssencePrice(1, false),
      stock: essence.currentStockMl ?? 0,
      freeShipping: Boolean(essence.freeShipping),
      photoUrl: essence.photoUrl,
      brand: essence.house?.name ?? essence.inspirationBrand ?? null,
      family: essence.olfactiveFamily?.name ?? null,
      familyTags: [
        essence.olfactiveFamily?.name,
        ...(essence.olfactiveTags ?? []).map((tag) => tag.name),
      ].filter((name): name is string => Boolean(name)),
      createdAt: (essence as Essence & { createdAt?: string }).createdAt,
    }));
    return [...productEntries, ...essenceEntries];
  }, [products, essences]);

  const typeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(entry.productType, (counts.get(entry.productType) ?? 0) + 1);
    return [...counts.entries()]
      .map(([value, count]) => ({ value: value.toLowerCase(), label: TYPE_LABELS[value] ?? value, count }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [entries]);

  const genderOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(entry.gender, (counts.get(entry.gender) ?? 0) + 1);
    return Object.entries(GENDER_LABELS).map(([value, label]) => ({
      value: value.toLowerCase(),
      label,
      count: counts.get(value) ?? 0,
    })).filter((option) => option.count > 0);
  }, [entries]);

  const brandOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      if (!entry.brand) continue;
      const value = entry.brand.toLowerCase();
      const current = counts.get(value);
      counts.set(value, { label: current?.label ?? entry.brand, count: (current?.count ?? 0) + 1 });
    }
    return [...counts.entries()]
      .map(([value, data]) => ({ value, ...data }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [entries]);

  const familyOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      const families = new Set(entry.familyTags ?? (entry.family ? [entry.family] : []));
      for (const family of families) {
        const value = family.toLowerCase();
        const current = counts.get(value);
        counts.set(value, { label: current?.label ?? family, count: (current?.count ?? 0) + 1 });
      }
    }
    return [...counts.entries()]
      .map(([value, data]) => ({ value, ...data }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [entries]);

  const priceOptions = PRICE_OPTIONS.map((option) => ({
    ...option,
    count: entries.filter((entry) => isInPriceRange(entry.price, [option.value])).length,
  })).filter((option) => option.count > 0);

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
    setVisibleCount(PAGE_SIZE);
  };

  const toggleMulti = (key: string, value: string) => {
    const current = paramValues(searchParams, key);
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    updateParam(key, next.length ? next.join(',') : null);
  };

  const clearFilters = () => {
    setSearchTerm('');
    setSearchParams({}, { replace: true });
    setVisibleCount(PAGE_SIZE);
  };

  const filtered = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    const result = entries.filter((entry) => {
      const type = entry.kind === 'ESSENCE' ? 'essence' : entry.productType.toLowerCase();
      if (selectedTypes.length > 0 && !selectedTypes.includes(type)) return false;
      if (selectedGenders.length > 0 && !selectedGenders.includes(entry.gender.toLowerCase())) return false;
      if (selectedBrands.length > 0 && !selectedBrands.includes((entry.brand ?? '').toLowerCase())) return false;
      if (selectedFamilies.length > 0) {
        const familyValues = (entry.familyTags ?? (entry.family ? [entry.family] : [])).map((family) => family.toLowerCase());
        if (!familyValues.some((family) => selectedFamilies.includes(family))) return false;
      }
      if (!isInPriceRange(entry.price, selectedPrices)) return false;
      if (freeShippingOnly && !entry.freeShipping) return false;
      if (availableOnly && entry.stock <= 0) return false;
      if (search) {
        const haystack = [entry.name, entry.brand, entry.family, TYPE_LABELS[entry.productType]]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return [...result].sort((a, b) => {
      if (sort === 'precio-asc') return a.price - b.price;
      if (sort === 'precio-desc') return b.price - a.price;
      if (sort === 'nombre') return a.name.localeCompare(b.name, 'es');
      if (sort === 'nuevos') return Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? '');
      return Number(b.freeShipping) - Number(a.freeShipping) || a.name.localeCompare(b.name, 'es');
    });
  }, [entries, selectedTypes, selectedGenders, selectedBrands, selectedFamilies, selectedPrices, freeShippingOnly, availableOnly, searchTerm, sort]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;
  const loading = productsLoading || essencesLoading;
  const error = productsError || essencesError;

  const activeChips: Array<{ label: string; onRemove: () => void }> = [
    ...selectedTypes.map((value) => ({
      label: TYPE_LABELS[value.toUpperCase()] ?? value,
      onRemove: () => toggleMulti('tipo', value),
    })),
    ...selectedGenders.map((value) => ({
      label: GENDER_LABELS[value.toUpperCase()] ?? value,
      onRemove: () => toggleMulti('genero', value),
    })),
    ...selectedBrands.map((value) => ({
      label: brandOptions.find((option) => option.value === value)?.label ?? value,
      onRemove: () => toggleMulti('marca', value),
    })),
    ...selectedFamilies.map((value) => ({
      label: familyOptions.find((option) => option.value === value)?.label ?? value,
      onRemove: () => toggleMulti('familia', value),
    })),
    ...selectedPrices.map((value) => ({
      label: PRICE_OPTIONS.find((option) => option.value === value)?.label ?? value,
      onRemove: () => toggleMulti('precio', value),
    })),
    ...(freeShippingOnly ? [{ label: 'Envío gratis', onRemove: () => updateParam('envio', null) }] : []),
    ...(availableOnly ? [{ label: 'Disponibles', onRemove: () => updateParam('disponible', null) }] : []),
    ...(queryFromUrl || searchTerm ? [{
      label: `“${searchTerm || queryFromUrl}”`,
      onRemove: () => {
        setSearchTerm('');
        updateParam('q', null);
      },
    }] : []),
  ];

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    updateParam('q', searchTerm.trim() || null);
  };

  const filterContent = (
    <>
      <FilterGroup title="Tipo" options={typeOptions} selected={selectedTypes} onToggle={(value) => toggleMulti('tipo', value)} defaultOpen />
      <FilterGroup title="Género" options={genderOptions} selected={selectedGenders} onToggle={(value) => toggleMulti('genero', value)} defaultOpen />
      {brandOptions.length > 0 && (
        <FilterGroup title="Marca / laboratorio" options={brandOptions} selected={selectedBrands} onToggle={(value) => toggleMulti('marca', value)} />
      )}
      <FilterGroup title="Familia olfativa" options={familyOptions} selected={selectedFamilies} onToggle={(value) => toggleMulti('familia', value)} />
      <FilterGroup title="Precio" options={priceOptions} selected={selectedPrices} onToggle={(value) => toggleMulti('precio', value)} />
      <details className={styles.filterGroup}>
        <summary>Disponibilidad</summary>
        <div className={styles.filterOptions}>
          <label className={styles.check}>
            <input type="checkbox" checked={availableOnly} onChange={() => updateParam('disponible', availableOnly ? null : '1')} />
            <span>Solo disponibles</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={freeShippingOnly} onChange={() => updateParam('envio', freeShippingOnly ? null : 'gratis')} />
            <span>Envío gratis en Armenia</span>
          </label>
        </div>
      </details>
      <button type="button" className={styles.clear} onClick={clearFilters}>Limpiar filtros</button>
    </>
  );

  return (
    <div className={styles.page}>
      <Seo
        title="Catálogo de perfumes, lociones y esencias | Variedades DANII"
        description="Explora lociones, esencias, cremas, shampoo, maquillaje, splash y accesorios en Armenia, Quindío."
        path="/catalogo"
      />
      <HomeTrustBar />
      <HomeHeader cartCount={cartItems.length} />
      <main className={styles.main}>
        <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
          <Link to="/">Inicio</Link>
          <ChevronRight size={12} />
          <span>Catálogo</span>
        </nav>

        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Selección completa</p>
            <h1 className={styles.title}>Catálogo</h1>
            <p className={styles.subtitle}>Encuentra tu aroma entre nuestras líneas y laboratorios.</p>
          </div>
          <button type="button" className={styles.mobileFilterBtn} onClick={() => setDrawerOpen(true)}>
            <SlidersHorizontal size={14} /> Filtros
          </button>
        </header>

        <form className={styles.searchWrap} onSubmit={submitSearch} role="search">
          <Search size={18} style={{ color: '#a07835', flex: 'none' }} />
          <input
            className={styles.search}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Busca por nombre, marca o familia…"
            aria-label="Buscar en el catálogo"
            type="search"
          />
          {searchTerm && (
            <button type="button" className={styles.clearSearch} onClick={() => { setSearchTerm(''); updateParam('q', null); }} aria-label="Limpiar búsqueda">
              <X size={15} />
            </button>
          )}
        </form>

        <div className={styles.activeChips}>
          {activeChips.map((chip) => (
            <button key={chip.label} type="button" className={styles.activeChip} onClick={chip.onRemove}>
              {chip.label} <X size={11} />
            </button>
          ))}
        </div>

        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="Filtros del catálogo">
            {filterContent}
          </aside>

          <div>
            <div className={styles.toolbar}>
              <div className={styles.toolbarLeft}>
                <span className={styles.count}>{filtered.length} productos</span>
                {hasMore && <span className={styles.sortLabel}>Mostrando {visible.length}</span>}
              </div>
              <div className={styles.toolbarRight}>
                <label htmlFor="catalog-sort" className={styles.sortLabel}>Ordenar</label>
                <select id="catalog-sort" className={styles.sort} value={sort} onChange={(event) => updateParam('orden', event.target.value === 'relevancia' ? null : event.target.value)}>
                  {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
            </div>

            {error ? (
              <div className={styles.empty}>
                <h2 className={styles.emptyTitle}>No pudimos cargar el catálogo</h2>
                <p>Revisa tu conexión e intenta de nuevo.</p>
              </div>
            ) : loading ? (
              <div className={styles.grid}>
                {Array.from({ length: 8 }).map((_, index) => <div key={index} className={styles.skeleton} />)}
              </div>
            ) : visible.length > 0 ? (
              <>
                <div className={styles.grid}>
                  {visible.map((entry) => <CatalogCard key={`${entry.kind}-${entry.id}`} item={entry} />)}
                </div>
                {hasMore && (
                  <button type="button" className={styles.loadMore} onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                    Ver más productos ({filtered.length - visible.length})
                  </button>
                )}
              </>
            ) : (
              <div className={styles.empty}>
                <h2 className={styles.emptyTitle}>No encontramos productos</h2>
                <p>Prueba con otros filtros o limpia la búsqueda.</p>
                <button type="button" className={styles.emptyAction} onClick={clearFilters}>Limpiar filtros</button>
              </div>
            )}
          </div>
        </div>
      </main>

      {drawerOpen && (
        <>
          <div className={styles.drawerBackdrop} onClick={() => setDrawerOpen(false)} />
          <div className={styles.drawer} role="dialog" aria-modal="true" aria-label="Filtros del catálogo">
            <div className={styles.drawerHeader}>
              <h2 className={styles.drawerTitle}>Filtros</h2>
              <button type="button" className={styles.drawerClose} onClick={() => setDrawerOpen(false)} aria-label="Cerrar filtros"><X size={20} /></button>
            </div>
            <div className={styles.drawerBody}>{filterContent}</div>
            <div className={styles.drawerFooter}>
              <button type="button" className={styles.clear} onClick={clearFilters}>Limpiar</button>
              <button type="button" className={styles.drawerApply} onClick={() => setDrawerOpen(false)}>Ver {filtered.length} productos</button>
            </div>
          </div>
        </>
      )}

      <StoreFooter />
      <FloatingWhatsApp />
      <BottomTabBar />
    </div>
  );
}
