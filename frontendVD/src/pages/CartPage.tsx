/**
 * CartPage.tsx — Shopping cart, order configuration, and checkout.
 *
 * Route: /carrito (public; checkout requires login)
 * Backend:
 *   POST /api/orders/quote — authoritative prices, discount and delivery fee
 *   POST /api/orders       — creates the order
 *
 * Sections:
 *  1. Empty cart state
 *  2. Cart items list with quantity steppers
 *  3. Gram preview card
 *  4. Order summary (subtotal, discount, delivery, total)
 *  5. Delivery type (pickup / domicilio)
 *  6. Payment method (Nequi / Bre-B)
 *  7. Confirm button + security note (sticky)
 */

import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Trash2, Truck, Store, Smartphone, ArrowLeftRight,
  Lock, MapPin, Minus, Plus, ShoppingBag,
} from 'lucide-react';
import { clsx } from 'clsx';
import { cartItemLineId, useCartStore } from '../stores/cartStore';
import { createOrder, getEssences, getProducts, quoteOrder } from '../services/api';
import { BUSINESS, ONLINE_PAYMENT_METHODS } from '../config/business';
import { queryKeys } from '../services/queryKeys';
import type { CartItem, Product, Essence } from '../types';
import { formatCOP } from '../utils/format';
import { useAuthStore } from '../stores/authStore';
import { getEssenceMlForOz } from '../utils/priceCalculator';
import { getImageSrc } from '../utils/imageUtils';
import { AppBar } from '../components/layout/AppBar';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { Seo } from '../components/seo/Seo';
import '../css/CartPage.css';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const DELIVERY_FEE = 5_000;

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  LOTION: 'Loción',
  CREAM: 'Crema',
  SHAMPOO: 'Shampoo',
  MAKEUP: 'Maquillaje',
  SPLASH: 'Splash',
  ACCESSORY: 'Accesorio',
  ESSENCE_CATALOG: 'Esencia',
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: CartItemRow
// ─────────────────────────────────────────────────────────────────────────────

interface CartItemRowProps {
  item: CartItem;
  onUpdateQty: (qty: number) => void;
  onRemove: () => void;
  isOutOfStock?: boolean;
}

function CartItemRow({ item, onUpdateQty, onRemove, isOutOfStock }: CartItemRowProps) {
  return (
    <div className={clsx('cart-item', isOutOfStock && 'cart-item--out-of-stock')}>
      {/* Thumbnail */}
      {item.photoUrl ? (
        <img
          src={getImageSrc(item.photoUrl)}
          alt={item.name}
          className="cart-item__thumb"
          loading="lazy"
        />
      ) : (
        <div className="cart-item__thumb-placeholder">
          <span>{item.name.charAt(0)}</span>
        </div>
      )}

      {/* Center info */}
      <div className="cart-item__info">
        <p className="cart-item__name">{item.name}</p>
        <div className="cart-item__meta">
          <span className="cart-item__type-badge">
            {PRODUCT_TYPE_LABELS[item.productType] ?? item.productType}
          </span>
          {item.essenceId && item.oz ? (
            <span className="cart-item__type-badge">{item.oz} oz</span>
          ) : null}
          {isOutOfStock && (
            <span className="cart-item__out-of-stock-badge">Agotado</span>
          )}
        </div>

        {/* Quantity stepper + line total */}
        <div className="cart-item__row">
          <div className="cart-item__stepper">
            <button
              onClick={() => onUpdateQty(item.quantity - 1)}
              disabled={item.quantity <= 1 || !!isOutOfStock}
              className="cart-item__stepper-btn"
              aria-label="Reducir cantidad"
            >
              <Minus size={14} strokeWidth={2} />
            </button>
            <span className="cart-item__stepper-qty">{item.quantity}</span>
            <button
              onClick={() => onUpdateQty(item.quantity + 1)}
              disabled={item.quantity >= 10 || !!isOutOfStock}
              className="cart-item__stepper-btn"
              aria-label="Aumentar cantidad"
            >
              <Plus size={14} strokeWidth={2} />
            </button>
          </div>

          <p className="cart-item__price">{formatCOP(item.lineTotal)}</p>
        </div>
      </div>

      {/* Delete */}
      <button
        onClick={onRemove}
        className="cart-item__delete"
        aria-label={`Eliminar ${item.name}`}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

export default function CartPage() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // ── Cart store ─────────────────────────────────────────────────────────────
  const items            = useCartStore((s) => s.items);
  const removeItem       = useCartStore((s) => s.removeItem);
  const updateQuantity   = useCartStore((s) => s.updateQuantity);
  const clearCart        = useCartStore((s) => s.clearCart);
  const deliveryType     = useCartStore((s) => s.deliveryType);
  const setDeliveryType  = useCartStore((s) => s.setDeliveryType);
  const paymentMethod    = useCartStore((s) => s.paymentMethod);
  const setPaymentMethod = useCartStore((s) => s.setPaymentMethod);
  const subtotal         = useCartStore((s) => s.subtotal());

  // ── Live product stock (to detect out-of-stock items in cart) ──────────────
  const { data: productsRes } = useQuery({
    queryKey: queryKeys.products,
    queryFn: getProducts,
    staleTime: 60_000,
  });
  const allProducts: Product[] = useMemo(() => {
    const body = productsRes?.data;
    return Array.isArray(body) ? body : (body?.products ?? []);
  }, [productsRes]);

  const { data: essencesRes } = useQuery({
    queryKey: ['cart-essences'],
    queryFn: () => getEssences({ limit: 200 }),
    staleTime: 60_000,
  });
  const allEssences: Essence[] = useMemo(() => {
    const body = essencesRes?.data;
    return Array.isArray(body) ? body : (body?.essences ?? []);
  }, [essencesRes]);

  // ── Local UI state ─────────────────────────────────────────────────────────
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [guestName, setGuestName]             = useState('');
  const [guestEmail, setGuestEmail]           = useState('');
  const [guestPhone, setGuestPhone]           = useState('');
  const [isSubmitting, setIsSubmitting]       = useState(false);
  const [errorMsg, setErrorMsg]               = useState('');

  // ── Computed ───────────────────────────────────────────────────────────────

  const deliveryFee = deliveryType === 'delivery' ? DELIVERY_FEE : 0;

  const outOfStockLines = useMemo(() => {
    const productStock = new Map(allProducts.map((p) => [p.id, p.stockUnits]));
    const essenceStock = new Map(
      allEssences.map((e) => [e.id, e.currentStockMl ?? 0]),
    );
    const out = new Set<string>();

    for (const item of items) {
      if (item.essenceId) {
        const requiredMl = getEssenceMlForOz(item.oz ?? 1) * item.quantity;
        if ((essenceStock.get(item.essenceId) ?? 0) < requiredMl) {
          out.add(cartItemLineId(item));
        }
      } else if ((productStock.get(item.productId) ?? 0) < item.quantity) {
        out.add(cartItemLineId(item));
      }
    }
    return out;
  }, [items, allProducts, allEssences]);

  const quoteItems = useMemo(
    () =>
      items.map((item) =>
        item.essenceId
          ? { essenceId: item.essenceId, oz: item.oz, quantity: item.quantity }
          : { productId: item.productId, quantity: item.quantity },
      ),
    [items],
  );

  const canQuote =
    items.length > 0 &&
    (deliveryType !== 'delivery' || deliveryAddress.trim().length >= 10);

  const { data: quoteRes, isError: quoteError } = useQuery({
    queryKey: ['cart-quote', quoteItems, deliveryType, deliveryAddress, isAuthenticated],
    queryFn: () =>
      quoteOrder({
        items: quoteItems,
        deliveryType: deliveryType === 'delivery' ? 'DELIVERY' : 'PICKUP',
        deliveryAddress:
          deliveryType === 'delivery' ? deliveryAddress.trim() : undefined,
      }),
    enabled: canQuote,
    staleTime: 30_000,
  });

  const quote = quoteRes?.data as
    | {
        subtotal: number;
        discount: number;
        deliveryFee: number;
        freeShippingApplied?: boolean;
        total: number;
      }
    | undefined;

  const displaySubtotal = quote?.subtotal ?? subtotal;
  const displayDelivery = quote?.deliveryFee ?? deliveryFee;
  const displayDiscount = quote?.discount ?? 0;
  const freeShippingApplied = quote?.freeShippingApplied ?? false;
  const finalTotal = quote?.total ?? subtotal + deliveryFee;

  // Determine why the button is disabled
  const disabledReason = useMemo(() => {
    if (items.length === 0) return '';
    if (outOfStockLines.size > 0) return 'Hay productos sin stock. Ajusta el carrito.';
    if (!isAuthenticated) {
      if (guestName.trim().length < 3) return 'Ingresa tu nombre completo';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())) return 'Ingresa un correo válido';
      if (!/^[0-9]{10}$/.test(guestPhone.trim())) return 'Ingresa un teléfono de 10 dígitos';
    }
    if (!paymentMethod) return 'Selecciona un método de pago';
    if (deliveryType === 'delivery' && deliveryAddress.trim().length < 10) {
      return 'Ingresa tu dirección de entrega';
    }
    if (quoteError) return 'No pudimos cotizar el pedido. Revisa tu conexión.';
    return '';
  }, [
    items.length,
    isAuthenticated,
    guestName,
    guestEmail,
    guestPhone,
    outOfStockLines,
    paymentMethod,
    deliveryType,
    deliveryAddress,
    quoteError,
  ]);

  const canSubmit = items.length > 0 && !disabledReason && !isSubmitting;

  // ── Order submission ───────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!paymentMethod) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const orderRes = await createOrder({
        items: items.map((item) =>
          item.essenceId
            ? { essenceId: item.essenceId, oz: item.oz, quantity: item.quantity }
            : { productId: item.productId, quantity: item.quantity },
        ),
        paymentMethod,
        type: 'ONLINE',
        walkInClientName: isAuthenticated ? undefined : guestName.trim(),
        walkInClientEmail: isAuthenticated ? undefined : guestEmail.trim(),
        walkInClientPhone: isAuthenticated ? undefined : guestPhone.trim(),
        deliveryType: deliveryType === 'delivery' ? 'DELIVERY' : 'PICKUP',
        deliveryAddress:
          deliveryType === 'delivery' ? deliveryAddress.trim() : undefined,
        notes:
          deliveryType === 'delivery' && deliveryAddress.trim()
            ? `Entrega: ${deliveryAddress.trim()}`
            : undefined,
      });

      const order: {
        id: string;
        orderNumber: string;
        total: number;
      } = orderRes.data?.order ?? orderRes.data;
      const orderId = order.id;
      const orderNumber = order.orderNumber ?? '';

      clearCart();

      const pendingState = {
        orderId,
        orderNumber,
        total: order.total ?? finalTotal,
        paymentMethod,
        deliveryType,
        deliveryAddress:
          deliveryType === 'delivery' ? deliveryAddress.trim() : undefined,
      };
      sessionStorage.setItem('danii_last_order', JSON.stringify(pendingState));

      navigate('/pago-pendiente', {
        state: pendingState,
        replace: true,
      });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        axiosErr?.response?.data?.message ??
          'Error al procesar el pedido. Intenta nuevamente.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── SECTION 1 — Empty cart ─────────────────────────────────────────────────

  if (items.length === 0) {
    return (
      <div className="cart-page">
        <Seo title="Mi carrito | Variedades DANII" description="Revisa tus productos y finaliza tu pedido." noindex />
        <h1 className="sr-only">Mi carrito</h1>
        <AppBar title="Mi carrito" showBack />
        <div className="cart-empty">
          <ShoppingBag size={56} className="cart-empty__icon" strokeWidth={1.2} />
          <div>
            <h2 className="cart-empty__heading">Tu carrito está vacío</h2>
            <p className="cart-empty__text">
              Explora nuestro catálogo y encuentra tu próximo producto favorito.
            </p>
          </div>
          <Link to="/catalogo" className="cart-empty__cta">
            Explorar productos
          </Link>
        </div>
        <BottomTabBar />
      </div>
    );
  }

  // ── FILLED CART ────────────────────────────────────────────────────────────

  return (
    <div className="cart-page">
      <Seo title="Mi carrito | Variedades DANII" description="Revisa tus productos y finaliza tu pedido." noindex />
      <h1 className="sr-only">Mi carrito</h1>
      <AppBar
        title={`Mi carrito (${items.length} producto${items.length !== 1 ? 's' : ''})`}
        showBack
      />

      <main className="cart-main">

        {/* ── SECTION 2 — Items list ───────────────────────────────────────── */}
        <div className="cart-items">
          {items.map((item) => {
            const lineId = cartItemLineId(item);
            return (
              <CartItemRow
                key={lineId}
                item={item}
                onUpdateQty={(qty) => updateQuantity(lineId, qty)}
                onRemove={() => removeItem(lineId)}
                isOutOfStock={outOfStockLines.has(lineId)}
              />
            );
          })}
        </div>

        {/* ── SECTION 4 — Order summary ────────────────────────────────────── */}
        <div className="cart-summary">
          <div className="cart-summary__row">
            <span className="cart-summary__row-label">Subtotal</span>
            <span className="cart-summary__row-value">{formatCOP(displaySubtotal)}</span>
          </div>

          {displayDiscount > 0 && (
            <div className="cart-summary__row">
              <span className="cart-summary__row-label">Descuento</span>
              <span className="cart-summary__row-value" style={{ color: 'var(--color-brand-pink)' }}>
                -{formatCOP(displayDiscount)}
              </span>
            </div>
          )}

          <div className="cart-summary__row">
            <span className="cart-summary__row-label">Domicilio</span>
            <span className={clsx('cart-summary__row-value', displayDelivery === 0 && 'cart-summary__row-value--free')}>
              {deliveryType === 'delivery'
                ? freeShippingApplied
                  ? 'Gratis por producto elegible'
                  : displayDelivery > 0
                    ? `+${formatCOP(displayDelivery)}`
                    : 'Gratis'
                : 'Gratis (recoger en tienda)'}
            </span>
          </div>

          <hr className="cart-summary__divider" />

          <div className="cart-summary__total">
            <span className="cart-summary__total-label">TOTAL</span>
            <span className="cart-summary__total-value">{formatCOP(finalTotal)}</span>
          </div>
        </div>

        {/* ── SECTION 6 — Delivery type ────────────────────────────────────── */}
        <div className="cart-delivery">
          <div className="cart-delivery__options">
            <button
              onClick={() => setDeliveryType('pickup')}
              className={clsx(
                'cart-delivery__option',
                deliveryType === 'pickup' && 'cart-delivery__option--active',
              )}
            >
              <Store size={22} className="cart-delivery__option-icon" strokeWidth={1.8} />
              <p className="cart-delivery__option-label">Recoger en tienda</p>
              <p className="cart-delivery__option-hint">Armenia · Gratis</p>
            </button>

            <button
              onClick={() => setDeliveryType('delivery')}
              className={clsx(
                'cart-delivery__option',
                deliveryType === 'delivery' && 'cart-delivery__option--active',
              )}
            >
              <Truck size={22} className="cart-delivery__option-icon" strokeWidth={1.8} />
              <p className="cart-delivery__option-label">Domicilio Armenia</p>
              <p className="cart-delivery__option-hint">+{formatCOP(DELIVERY_FEE)}</p>
            </button>
          </div>

          {/* Address input — slides down when delivery selected */}
          <div className={clsx(
            'cart-delivery__address',
            deliveryType === 'delivery' ? 'cart-delivery__address--visible' : 'cart-delivery__address--hidden',
          )}>
            <div className="cart-delivery__address-input">
              <MapPin size={16} />
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Dirección de entrega (mín. 10 caracteres)"
              />
            </div>
          </div>
        </div>

        {/* ── Guest contact data ───────────────────────────────────────────── */}
        {!isAuthenticated && (
          <div className="cart-payment">
            <h3 className="cart-payment__title">Datos de contacto</h3>
            <p className="text-[11px] text-muted mb-3">
              Compra como invitado. Si quieres acumular puntos y ver tus pedidos,{' '}
              <Link to="/login" className="text-brand-pink underline">inicia sesión</Link>.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Nombre completo"
                autoComplete="name"
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-pink"
              />
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="Correo electrónico"
                autoComplete="email"
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-pink"
              />
              <input
                type="tel"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                placeholder="Teléfono (10 dígitos)"
                autoComplete="tel"
                inputMode="numeric"
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-pink"
              />
            </div>
          </div>
        )}

        {/* ── SECTION 7 — Payment method ───────────────────────────────────── */}
        <div className="cart-payment">
          <h3 className="cart-payment__title">¿Cómo vas a pagar?</h3>

          {ONLINE_PAYMENT_METHODS.map((method) => {
            const Icon = method.value === 'NEQUI' ? Smartphone : ArrowLeftRight;
            return (
              <button
                key={method.value}
                onClick={() => setPaymentMethod(method.value)}
                className={clsx(
                  'cart-payment__method',
                  paymentMethod === method.value && 'cart-payment__method--active',
                )}
              >
                <div className="cart-payment__method-inner">
                  <Icon size={20} className="cart-payment__method-icon" />
                  <div>
                    <p className="cart-payment__method-label">{method.label}</p>
                    <p className="cart-payment__method-desc">{method.description}</p>
                  </div>
                </div>
              </button>
            );
          })}

          {paymentMethod && (
            <p className="text-[11px] text-muted text-center mt-2">
              Transfiere a{' '}
              <span className="font-semibold text-text-primary">{BUSINESS.phone}</span>
              {' · '}Nequi / Bre-B · Variedades DANII
            </p>
          )}
        </div>

        {/* Error banner */}
        {errorMsg && (
          <div className="cart-error">
            <p className="cart-error__text">{errorMsg}</p>
          </div>
        )}
      </main>

      {/* ── SECTION 8 — Sticky confirm bar ─────────────────────────────────── */}
      <div className="cart-confirm-bar">
        <div className="cart-confirm-bar__inner">
          <span className="cart-confirm-bar__secure">
            <Lock size={12} strokeWidth={2} />
            Pago seguro
          </span>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={clsx(
              'cart-confirm-bar__submit',
              canSubmit ? 'cart-confirm-bar__submit--active' : 'cart-confirm-bar__submit--disabled',
            )}
          >
            {isSubmitting ? (
              <>
                <span className="cart-confirm-bar__spinner" />
                Procesando...
              </>
            ) : (
              `Realizar pedido — ${formatCOP(finalTotal)}`
            )}
          </button>
        </div>
        {disabledReason && (
          <p className="cart-confirm-bar__reason">{disabledReason}</p>
        )}
      </div>

      <BottomTabBar />
    </div>
  );
}
