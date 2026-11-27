/**
 * HomePage — Premium Landing page for Variedades DANII.
 *
 * Sections (full-screen scroll-snap):
 *  1. Cinematic hero   — Glass blobs, falling petals, Playfair heading, dual CTA
 *  2. Bento Grid       — ¿Por qué elegirnos? 4 premium cards
 *  3. Catálogo Bento   — Category discovery grid replacing old Collection
 *  4. Loyalty teaser   — Conditional on auth state
 *
 * BottomTabBar fixed at bottom.
 */

import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import '../css/HomePage.css';
import { getProducts, getEssences, getMyGramAccount } from '../services/api';
import { queryKeys } from '../services/queryKeys';
import { useAuthStore } from '../stores/authStore';
import { useCartStore } from '../stores/cartStore';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { StoreFooter } from '../components/layout/StoreFooter';
import { gramProgress } from '../utils/priceCalculator';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { Seo } from '../components/seo/Seo';
import { localBusinessJsonLd } from '../utils/structuredData';
import {
  HeroSection,
  BentoSection,
  CatalogBentoSection,
  LoyaltySection,
} from '../components/home';
import type { Product, Essence, GramAccount } from '../types';

const CATEGORY_ORDER = ['LOTION_MUJER', 'LOTION_HOMBRE', 'CREAM', 'SHAMPOO', 'MAKEUP', 'SPLASH', 'ACCESSORY'];

function parseProducts(data: unknown): Product[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && 'data' in data) {
    const inner = (data as Record<string, unknown>).data;
    if (Array.isArray(inner)) return inner;
  }
  return [];
}

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const cartItems = useCartStore((s) => s.items);
  const cartCount = cartItems.length;

  const addRef = useScrollReveal();

  const {
    data: productsData,
    isLoading: productsLoading,
    isError: productsError,
    refetch: retryProducts,
  } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: getProducts,
    staleTime: 2 * 60 * 1000,
  });

  const allProducts = useMemo(() => {
    return parseProducts(productsData?.data ?? productsData).filter((p: Product) => p.active);
  }, [productsData]);

  const { data: essencesData } = useQuery({
    queryKey: queryKeys.essences,
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 2 * 60 * 1000,
  });

  const essenceCount = useMemo(() => {
    const body = essencesData?.data ?? essencesData;
    const raw = Array.isArray(body) ? body : (body?.essences ?? []);
    return Array.isArray(raw)
      ? raw.filter((e: Essence) => e.active !== false).length
      : 0;
  }, [essencesData]);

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

  const { data: gramRes } = useQuery({
    queryKey: queryKeys.gramAccount,
    queryFn: getMyGramAccount,
    enabled: isAuthenticated,
    staleTime: 2 * 60_000,
  });
  const gram = (gramRes?.data?.account ?? gramRes?.data) as GramAccount | undefined;
  const currentGrams = gram?.currentGrams ?? 0;
  const pct = gramProgress(currentGrams);

  return (
    <div className="home-page">
      <Seo
        title="Variedades DANII | Perfumería en Armenia, Quindío"
        description="Esencias, lociones, cremas y accesorios de perfumería en Armenia, Quindío. Compra online o recoge en el local. Paga por Nequi o Bre-B."
        path="/"
        jsonLd={localBusinessJsonLd()}
      />
      <HeroSection
        cartCount={cartCount}
        user={user}
        onNavigate={navigate}
      />

      <BentoSection addRef={addRef} />

      <CatalogBentoSection
        productsByType={productsByType}
        essenceCount={essenceCount}
        isLoading={productsLoading}
        isError={productsError}
        onRetry={retryProducts}
      />

      <LoyaltySection
        isAuthenticated={isAuthenticated}
        user={user}
        gram={gram}
        currentGrams={currentGrams}
        pct={pct}
        onNavigate={navigate}
        addRef={addRef}
      />

      <StoreFooter />
      <BottomTabBar />
    </div>
  );
}
