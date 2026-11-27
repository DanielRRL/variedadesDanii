import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CartItem, Product } from '../types';
import type { OnlinePaymentMethod } from '../config/business';

const MAX_QUANTITY_PER_ITEM = 10;

export function makeLineId(productId: string, essenceId?: string, oz?: number): string {
  return `${productId}:${essenceId ?? ''}:${oz ?? ''}`;
}

export function cartItemLineId(item: CartItem): string {
  return item.lineId ?? makeLineId(item.productId, item.essenceId, item.oz);
}

interface CartState {
  items: CartItem[];
  deliveryType: 'pickup' | 'delivery';
  paymentMethod: OnlinePaymentMethod | '';
  nequiPhone: string;
}

interface CartActions {
  addItem: (
    product: Product,
    quantity?: number,
    meta?: { essenceId?: string; oz?: number },
  ) => void;
  removeItem: (lineId: string) => void;
  updateQuantity: (lineId: string, qty: number) => void;
  clearCart: () => void;
  setDeliveryType: (type: CartState['deliveryType']) => void;
  setPaymentMethod: (method: CartState['paymentMethod']) => void;
  setNequiPhone: (phone: string) => void;
  subtotal: () => number;
  grandTotal: () => number;
}

export const useCartStore = create<CartState & CartActions>()(
  persist(
    (set, get) => ({
  items: [],
  deliveryType: 'pickup',
  paymentMethod: '',
  nequiPhone: '',

  addItem: (product, quantity = 1, meta) =>
    set((state) => {
      const lineId = makeLineId(product.id, meta?.essenceId, meta?.oz);
      const existing = state.items.find(
        (i) => (i.lineId ?? makeLineId(i.productId, i.essenceId, i.oz)) === lineId,
      );
      if (existing) {
        const newQty = Math.min(existing.quantity + quantity, MAX_QUANTITY_PER_ITEM);
        return {
          items: state.items.map((i) =>
            (i.lineId ?? makeLineId(i.productId, i.essenceId, i.oz)) === lineId
              ? { ...i, quantity: newQty, lineTotal: newQty * i.unitPrice }
              : i
          ),
        };
      }
      const qty = Math.min(quantity, MAX_QUANTITY_PER_ITEM);
      const item: CartItem = {
        lineId,
        productId: product.id,
        essenceId: meta?.essenceId,
        oz: meta?.oz,
        name: product.name,
        productType: product.productType,
        quantity: qty,
        unitPrice: product.price,
        lineTotal: qty * product.price,
        photoUrl: product.photoUrl,
      };
      return { items: [...state.items, item] };
    }),

  removeItem: (lineId) =>
    set((state) => ({
      items: state.items.filter(
        (i) => (i.lineId ?? makeLineId(i.productId, i.essenceId, i.oz)) !== lineId,
      ),
    })),

  updateQuantity: (lineId, qty) =>
    set((state) => {
      if (qty <= 0) {
        return {
          items: state.items.filter(
            (i) => (i.lineId ?? makeLineId(i.productId, i.essenceId, i.oz)) !== lineId,
          ),
        };
      }
      const capped = Math.min(qty, MAX_QUANTITY_PER_ITEM);
      return {
        items: state.items.map((i) =>
          (i.lineId ?? makeLineId(i.productId, i.essenceId, i.oz)) === lineId
            ? { ...i, quantity: capped, lineTotal: capped * i.unitPrice }
            : i
        ),
      };
    }),

  clearCart: () =>
    set({
      items: [],
      paymentMethod: '',
      nequiPhone: '',
    }),

  setDeliveryType: (type) => set({ deliveryType: type }),

  setPaymentMethod: (method) => set({ paymentMethod: method }),

  setNequiPhone: (phone) => set({ nequiPhone: phone }),

  subtotal: () =>
    get().items.reduce((sum, item) => sum + item.lineTotal, 0),

  grandTotal: () => get().subtotal(),
    }),
    { name: 'danii_cart', storage: createJSONStorage(() => sessionStorage) }
  )
);
