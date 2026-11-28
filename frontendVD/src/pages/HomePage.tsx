import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getProducts, getEssences, getHomeHighlights, getMyGramAccount } from '../services/api';
import { queryKeys } from '../services/queryKeys';
import { useAuthStore } from '../stores/authStore';
import { useCartStore } from '../stores/cartStore';
import { useToastStore } from '../stores/toastStore';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { StoreFooter } from '../components/layout/StoreFooter';
import { FloatingWhatsApp } from '../components/layout/FloatingWhatsApp';
import { HomeTrustBar } from '../components/home/HomeTrustBar';
import { HomeHeader } from '../components/home/HomeHeader';
import { HomeHero } from '../components/home/HomeHero';
import { HomeSearch } from '../components/home/HomeSearch';
import { ProductSpotlight } from '../components/home/ProductSpotlight';
import { ScentFamilyStrip } from '../components/home/ScentFamilyStrip';
import { HomeCollections } from '../components/home/HomeCollections';
import { HomeTrust } from '../components/home/HomeTrust';
import { HomeLoyaltyStrip } from '../components/home/HomeLoyaltyStrip';
import { Seo } from '../components/seo/Seo';
import { localBusinessJsonLd } from '../utils/structuredData';
import { getEssencePrice } from '../utils/priceCalculator';
import type { Essence, GramAccount, HomeCatalogItem, HomeHighlights, Product } from '../types';

function parseProducts(data: unknown): Product[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && 'data' in data) {
    const inner = (data as Record<string, unknown>).data;
    if (Array.isArray(inner)) return inner as Product[];
    if (inner && typeof inner === 'object' && Array.isArray((inner as Record<string, unknown>).products)) {
      return (inner as Record<string, unknown>).products as Product[];
    }
  }
  if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).products)) {
    return (data as Record<string, unknown>).products as Product[];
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

function productToHomeItem(product: Product): HomeCatalogItem {
  return {
    id: product.id,
    kind: 'PRODUCT',
    name: product.name,
    brand: product.brand ?? null,
    priceFrom: product.price,
    photoUrl: product.photoUrl ?? null,
    gender: product.gender,
    productType: product.productType,
    family: product.olfactiveFamily?.name ?? null,
    topNotes: product.topNotes ?? [],
    heartNotes: product.heartNotes ?? [],
    baseNotes: product.baseNotes ?? [],
    intensity: product.intensity ?? null,
    durationHours: product.durationHours ?? null,
    stock: product.stockUnits,
    freeShipping: Boolean(product.freeShipping),
    createdAt: product.createdAt ?? new Date(0).toISOString(),
    soldCount: 0,
    favoriteCount: 0,
  };
}

function essenceToHomeItem(essence: Essence): HomeCatalogItem {
  return {
    id: essence.id,
    kind: 'ESSENCE',
    name: essence.name,
    brand: essence.house?.name ?? essence.inspirationBrand ?? null,
    priceFrom: getEssencePrice(1, false),
    photoUrl: essence.photoUrl ?? null,
    gender: essence.gender ?? 'UNISEX',
    family: essence.olfactiveFamily?.name,
    topNotes: essence.topNotes ?? [],
    heartNotes: essence.heartNotes ?? [],
    baseNotes: essence.baseNotes ?? [],
    intensity: essence.intensity ?? null,
    durationHours: essence.durationHours ?? null,
    stock: essence.currentStockMl ?? 0,
    freeShipping: Boolean(essence.freeShipping),
    createdAt: (essence as Essence & { createdAt?: string }).createdAt ?? new Date(0).toISOString(),
    soldCount: 0,
    favoriteCount: 0,
  };
}

function fallbackHighlights(products: HomeCatalogItem[], essences: HomeCatalogItem[]): HomeHighlights {
  const items = [...products, ...essences];
  const newArrivals = [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const recommended = [...items].filter((item) => item.stock > 0);
  return {
    bestSellers: newArrivals.slice(0, 8),
    favorites: newArrivals.slice(0, 8),
    newArrivals: newArrivals.slice(0, 8),
    dailyPick: newArrivals[0] ?? null,
    recommended: recommended.slice(0, 8),
  };
}

export default function HomePage() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const addToast = useToastStore((s) => s.addToast);

  const { data: productsData } = useQuery({
    queryKey: queryKeys.productsFeatured,
    queryFn: getProducts,
    staleTime: 2 * 60 * 1000,
  });

  const { data: essencesData } = useQuery({
    queryKey: queryKeys.essences,
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 2 * 60 * 1000,
  });

  const { data: highlightsData } = useQuery({
    queryKey: queryKeys.homeHighlights,
    queryFn: () => getHomeHighlights(8),
    staleTime: 60 * 1000,
  });

  const { data: gramRes } = useQuery({
    queryKey: queryKeys.gramAccount,
    queryFn: getMyGramAccount,
    enabled: isAuthenticated,
    staleTime: 2 * 60_000,
  });

  const products = useMemo(
    () => parseProducts(productsData?.data ?? productsData).filter((product) => product.active),
    [productsData],
  );
  const essences = useMemo(
    () => parseEssences(essencesData?.data ?? essencesData).filter((essence) => essence.active !== false),
    [essencesData],
  );

  const productItems = useMemo(() => products.map(productToHomeItem), [products]);
  const essenceItems = useMemo(() => essences.map(essenceToHomeItem), [essences]);
  const fallback = useMemo(
    () => fallbackHighlights(productItems, essenceItems),
    [productItems, essenceItems],
  );
  const highlighted = (highlightsData?.data ?? null) as HomeHighlights | null;
  const highlights = highlighted?.bestSellers ? highlighted : fallback;

  const heroItems = useMemo(() => {
    const withPhotos = [...productItems, ...essenceItems].filter((item) => Boolean(item.photoUrl));
    return withPhotos.slice(0, 3);
  }, [productItems, essenceItems]);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    for (const essence of essences) {
      const name = essence.olfactiveFamily?.name;
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [essences]);

  const collectionCards = useMemo(() => {
    const women = productItems.filter((item) => item.productType === 'LOTION' && item.gender !== 'HOMBRE');
    const men = productItems.filter((item) => item.productType === 'LOTION' && item.gender !== 'MUJER');
    return [
      {
        eyebrow: 'Para ella',
        title: 'Lociones mujer',
        count: women.length,
        href: '/catalogo?tipo=lotion&genero=mujer',
        photoUrl: women[0]?.photoUrl,
      },
      {
        eyebrow: 'Para él',
        title: 'Lociones hombre',
        count: men.length,
        href: '/catalogo?tipo=lotion&genero=hombre',
        photoUrl: men[0]?.photoUrl,
      },
      {
        eyebrow: 'Al granel',
        title: 'Esencias en onzas',
        count: essenceItems.length,
        href: '/catalogo?tipo=essence',
        photoUrl: essenceItems[0]?.photoUrl,
      },
    ];
  }, [productItems, essenceItems]);

  const gram = (gramRes?.data?.account ?? gramRes?.data) as GramAccount | undefined;
  const currentGrams = gram?.currentGrams ?? 0;

  const handleAdd = (item: HomeCatalogItem) => {
    if (item.kind === 'ESSENCE') {
      navigate(`/esencia/${item.id}`);
      return;
    }

    addItem({
      id: item.id,
      name: item.name,
      productType: (item.productType ?? 'LOTION') as Product['productType'],
      price: item.priceFrom,
      active: true,
      stockUnits: item.stock,
      photoUrl: item.photoUrl ?? undefined,
      gender: item.gender as Product['gender'],
      freeShipping: item.freeShipping,
    }, 1);
    addToast(`${item.name} agregado al carrito.`, 'success');
  };

  return (
    <div>
      <Seo
        title="Variedades DANII | Perfumería en Armenia, Quindío"
        description="Lociones de laboratorios nacionales, esencias preparadas en onzas e inspiraciones seleccionadas en Armenia. Compra online o recoge en tienda."
        path="/"
        jsonLd={localBusinessJsonLd()}
      />
      <HomeTrustBar />
      <HomeHeader cartCount={cartItems.length} />
      <main>
        <HomeHero items={heroItems} />
        <HomeSearch />
        <ProductSpotlight highlights={highlights} onAdd={handleAdd} />
        <ScentFamilyStrip families={families} />
        <HomeCollections cards={collectionCards} />
        <HomeTrust />
        <HomeLoyaltyStrip isAuthenticated={isAuthenticated} currentGrams={currentGrams} />
      </main>
      <StoreFooter />
      <FloatingWhatsApp />
      <BottomTabBar />
    </div>
  );
}
