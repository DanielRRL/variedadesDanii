import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart, ShoppingBag } from 'lucide-react';
import { getFavoriteItems } from '../services/api';
import AdminEmptyState from '../components/admin/AdminEmptyState';
import { AppBar } from '../components/layout/AppBar';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { Seo } from '../components/seo/Seo';
import { CatalogCard } from '../components/catalog/CatalogCard';
import type { Product, Essence } from '../types';
import type { CatalogEntry } from '../types/catalog';
import { getEssencePrice } from '../utils/priceCalculator';
import '../css/FavoritesPage.css';

export default function FavoritesPage() {
  const navigate = useNavigate();

  const { data: res, isLoading, isError, refetch } = useQuery({
    queryKey: ['favorites', 'items'],
    queryFn: () => getFavoriteItems(),
    staleTime: 30 * 1000,
  });

  const products: Product[] = res?.data?.products ?? [];
  const essences: Essence[] = res?.data?.essences ?? [];
  const totalItems = products.length + essences.length;

  return (
    <div className="fav-page">
      <Seo title="Mis favoritos | Variedades DANII" description="Tus productos y esencias favoritas en Variedades DANII." noindex />
      <h1 className="sr-only">Mis favoritos</h1>
      <AppBar title="Mis Favoritos" showBack variant="catalog" />

      <main className="fav-main">
        {isLoading && (
          <div className="fav-grid">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="fav-skeleton">
                <div className="fav-skeleton__image" />
                <div className="fav-skeleton__body">
                  <div className="fav-skeleton__line fav-skeleton__line--title" />
                  <div className="fav-skeleton__line fav-skeleton__line--subtitle" />
                  <div className="fav-skeleton__line fav-skeleton__line--action" />
                </div>
              </div>
            ))}
          </div>
        )}

        {isError && (
          <AdminEmptyState
            icon={ShoppingBag}
            title="No pudimos cargar tus favoritos"
            description="Intenta de nuevo en unos segundos"
            variant="error"
            onRetry={() => refetch()}
          />
        )}

        {!isLoading && !isError && totalItems === 0 && (
          <AdminEmptyState
            icon={Heart}
            title="No tienes favoritos aún"
            description="Guarda los productos y esencias que más te gusten tocando el corazón"
            action={{
              label: 'Explorar catálogo',
              onClick: () => navigate('/catalogo'),
            }}
          />
        )}

        {!isLoading && !isError && totalItems > 0 && (
          <div className="fav-grid">
            {[
              ...products.map((product): CatalogEntry => ({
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
              })),
              ...essences.map((essence): CatalogEntry => ({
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
                familyTags: [
                  essence.olfactiveFamily?.name,
                  ...(essence.olfactiveTags ?? []).map((tag) => tag.name),
                ].filter((name): name is string => Boolean(name)),
                createdAt: (essence as Essence & { createdAt?: string }).createdAt,
              })),
            ].map((entry) => (
              <CatalogCard key={`${entry.kind}-${entry.id}`} item={entry} />
            ))}
          </div>
        )}
      </main>

      <BottomTabBar />
    </div>
  );
}
