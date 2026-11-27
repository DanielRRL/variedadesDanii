/**
 * Precios de una orden. Es la unica fuente de verdad para el backend:
 * el frontend solo muestra el resultado del quote.
 */

import { IProductRepository } from "../../domain/repositories/IProductRepository";
import { IEssenceRepository } from "../../domain/repositories/IEssenceRepository";
import { AppError } from "../../utils/AppError";
import {
  DELIVERY_FEE,
  getEssenceMlForOz,
  getEssencePrice,
  OZ_TO_ML,
} from "../../config/pricing";

export type PricingItemInput = {
  productId?: string;
  essenceId?: string;
  quantity: number;
  oz?: number;
  isRefill?: boolean;
};

export type OrderItemType = "PRODUCT" | "ESSENCE" | "SERVICE";
export type DeliveryType = "PICKUP" | "DELIVERY";

export interface PreparedOrderItem {
  productId: string | null;
  essenceId: string | null;
  bottleId: string | null;
  itemType: OrderItemType;
  itemName: string;
  quantity: number;
  oz: number | null;
  mlQuantity: number | null;
  unitPrice: number;
  subtotal: number;
  freeShipping: boolean;
}

export interface OrderDiscountLine {
  type: "LOYALTY_LEVEL" | "POINTS_REDEEM" | "MANUAL";
  percentage: number;
  amount: number;
  description: string;
}

export interface OrderQuote {
  items: PreparedOrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  freeShippingApplied: boolean;
  total: number;
  discounts: OrderDiscountLine[];
}

/** Porcentaje maximo de descuento acumulado sobre productos elegibles. */
export const MAX_ORDER_DISCOUNT_PCT = 20;

export class PricingService {
  constructor(
    private readonly productRepo: IProductRepository,
    private readonly essenceRepo: IEssenceRepository,
  ) {}

  /**
   * Convierte el payload del cliente en lineas con precio de servidor.
   * Acepta el formato nuevo ({essenceId, oz}) y el legado ({productId}).
   */
  async prepareItems(
    input: PricingItemInput[],
    options: { allowRefill?: boolean } = {},
  ): Promise<PreparedOrderItem[]> {
    if (!Array.isArray(input) || input.length === 0) {
      throw AppError.badRequest("At least one item is required");
    }

    const items: PreparedOrderItem[] = [];
    for (const raw of input) {
      const quantity = Number(raw.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100) {
        throw AppError.badRequest("quantity must be an integer between 1 and 100");
      }
      if (raw.isRefill && !options.allowRefill) {
        throw AppError.badRequest("Refill is only available in store");
      }

      if (raw.essenceId) {
        items.push(
          await this.prepareEssence(raw.essenceId, quantity, raw.oz, Boolean(raw.isRefill)),
        );
        continue;
      }

      const product = raw.productId
        ? await this.productRepo.findByIdWithRelations(raw.productId)
        : null;
      if (product) {
        items.push(this.prepareProduct(product, quantity));
        continue;
      }

      // Compatibilidad: el carrito anterior enviaba el UUID de la esencia
      // como productId. Se intenta resolver como esencia antes de fallar.
      if (raw.productId) {
        const essence = await this.essenceRepo.findById(raw.productId);
        if (essence) {
          items.push(
            await this.prepareEssence(
              raw.productId,
              quantity,
              raw.oz,
              Boolean(raw.isRefill),
            ),
          );
          continue;
        }
      }

      throw AppError.notFound(
        `Product or essence ${raw.productId ?? raw.essenceId ?? ""} not found`,
      );
    }

    return items;
  }

  /** Calcula subtotal, descuento de nivel, domicilio y total. */
  calculateTotals(
    items: PreparedOrderItem[],
    options: {
      deliveryType?: DeliveryType;
      loyaltyDiscountPct?: number;
      extraDiscounts?: OrderDiscountLine[];
    } = {},
  ): OrderQuote {
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const productBase = items
      .filter((item) => item.itemType === "PRODUCT")
      .reduce((sum, item) => sum + item.subtotal, 0);

    const discounts: OrderDiscountLine[] = [];
    const levelPct = Math.max(0, options.loyaltyDiscountPct ?? 0);
    if (levelPct > 0 && productBase > 0) {
      const amount = Math.round(productBase * (levelPct / 100));
      if (amount > 0) {
        discounts.push({
          type: "LOYALTY_LEVEL",
          percentage: levelPct,
          amount,
          description: `Descuento por nivel de fidelidad (${levelPct}%)`,
        });
      }
    }

    discounts.push(...(options.extraDiscounts ?? []));

    const rawDiscount = discounts.reduce((sum, d) => sum + d.amount, 0);
    const maxDiscount = Math.round(
      (subtotal * MAX_ORDER_DISCOUNT_PCT) / 100,
    );
    const discount = Math.min(rawDiscount, maxDiscount);
    const freeShippingApplied = items.some((item) => item.freeShipping);
    const deliveryFee =
      options.deliveryType === "DELIVERY" && !freeShippingApplied
        ? DELIVERY_FEE
        : 0;
    const total = Math.max(0, subtotal - discount + deliveryFee);

    return {
      items,
      subtotal,
      discount,
      deliveryFee,
      freeShippingApplied,
      total,
      discounts,
    };
  }

  private async prepareEssence(
    essenceId: string,
    quantity: number,
    rawOz: number | undefined,
    isRefill: boolean,
  ): Promise<PreparedOrderItem> {
    const essence = await this.essenceRepo.findById(essenceId);
    if (!essence) {
      throw AppError.notFound(`Essence ${essenceId} not found`);
    }
    if (!essence.active) {
      throw AppError.badRequest(`Essence "${essence.name}" is not available`);
    }

    const oz = rawOz === undefined ? 1 : Number(rawOz);
    if (!Number.isFinite(oz) || oz <= 0 || oz > 10) {
      throw AppError.badRequest("oz must be greater than 0 and at most 10");
    }
    const mlQuantity = getEssenceMlForOz(oz);
    const unitPrice = getEssencePrice(oz, isRefill);
    if (unitPrice <= 0) {
      throw AppError.badRequest("Invalid essence price");
    }

    return {
      productId: null,
      essenceId: essence.id!,
      bottleId: null,
      itemType: "ESSENCE",
      itemName: essence.name,
      quantity,
      oz,
      mlQuantity,
      unitPrice,
      subtotal: Math.round(unitPrice * quantity),
      freeShipping: Boolean(essence.freeShipping),
    };
  }

  private prepareProduct(product: any, quantity: number): PreparedOrderItem {
    if (!product.active) {
      throw AppError.badRequest(`Product "${product.name}" is not available`);
    }
    if (!Number.isFinite(product.price) || product.price <= 0) {
      throw AppError.badRequest(`Product "${product.name}" has no valid price`);
    }

    const isPerfume = product.category === "PERFUME";
    const mlQuantity = isPerfume ? product.mlQuantity ?? null : null;
    const oz =
      mlQuantity !== null
        ? Math.round(mlQuantity / OZ_TO_ML)
        : null;

    return {
      productId: product.id,
      essenceId: product.essenceId ?? null,
      bottleId: product.bottleId ?? null,
      itemType: "PRODUCT",
      itemName: product.name,
      quantity,
      oz,
      mlQuantity,
      unitPrice: product.price,
      subtotal: Math.round(product.price * quantity),
      freeShipping: Boolean(product.freeShipping),
    };
  }
}
