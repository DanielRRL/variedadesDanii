/**
 * Ventas presenciales (POS).
 * Usa el mismo PricingService que e-commerce, descuenta stock de forma
 * atomica, registra pago manual confirmado y emite la factura propia.
 */

import prisma from "../../config/database";
import {
  OrderDiscountLine,
  PreparedOrderItem,
  PricingService,
} from "./PricingService";
import { GameTokenService } from "./GameTokenService";
import { SaleInvoiceService, SaleInvoiceData } from "./SaleInvoiceService";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { GRAM_PRICE, OZ_TO_ML, getEssenceMlFromProductMl } from "../../config/pricing";
import { generateOrderNumber } from "../../utils/orderNumber";
import { EarnPointsAfterOrderUseCase } from "../usecases/EarnPointsAfterOrderUseCase";
import { EarnGramAfterOrderUseCase } from "../usecases/EarnGramAfterOrderUseCase";

export interface POSSaleInput {
  items?: Array<{
    productId?: string;
    essenceId?: string;
    quantity: number;
    oz?: number;
    isRefill?: boolean;
    mlQuantity?: number;
  }>;
  products?: Array<{
    productId?: string;
    essenceId?: string;
    quantity: number;
    ozOverride?: number;
    isRefill?: boolean;
    mlQuantity?: number;
  }>;
  paymentMethod: "CASH" | "NEQUI" | "DAVIPLATA" | "BANCOLOMBIA" | "TRANSFERENCIA";
  userId?: string;
  sellerId: string;
  walkInClientName?: string;
  walkInClientEmail?: string;
  walkInClientPhone?: string;
  notes?: string;
  discount?: number;
  isRefill?: boolean;
  extraGrams?: number;
}

export interface POSSaleResult {
  order: any;
  invoice: SaleInvoiceData;
  tokenIssued: boolean;
}

const POS_PAYMENT_METHODS = new Set([
  "CASH",
  "NEQUI",
  "DAVIPLATA",
  "BANCOLOMBIA",
  "TRANSFERENCIA",
]);

export class SalesService {
  constructor(
    private readonly pricingService: PricingService,
    private readonly gameTokenService: GameTokenService,
    private readonly saleInvoiceService: SaleInvoiceService,
    private readonly earnPointsUseCase: EarnPointsAfterOrderUseCase,
    private readonly earnGramUseCase: EarnGramAfterOrderUseCase,
  ) {}

  async createPOSSale(input: POSSaleInput): Promise<POSSaleResult> {
    if (!POS_PAYMENT_METHODS.has(input.paymentMethod)) {
      throw AppError.badRequest("Unsupported payment method for POS");
    }
    if (!input.sellerId) {
      throw AppError.badRequest("sellerId is required");
    }

    const rawItems = input.items ?? input.products ?? [];
    const normalized = rawItems.map((item: any) => {
      const ml = item.mlQuantity ?? item.ml;
      const oz =
        item.oz ??
        item.ozOverride ??
        (ml ? Math.round(Number(ml) / OZ_TO_ML) : undefined);
      return {
        productId: item.essenceId ? undefined : item.productId,
        essenceId: item.essenceId,
        quantity: item.quantity,
        oz,
        isRefill: item.isRefill ?? input.isRefill ?? false,
      };
    });

    const prepared = await this.pricingService.prepareItems(normalized, {
      allowRefill: true,
    });

    const extraGrams = Number(input.extraGrams ?? 0);
    if (extraGrams < 0 || !Number.isInteger(extraGrams) || extraGrams > 100) {
      throw AppError.badRequest("extraGrams must be an integer between 0 and 100");
    }
    const extraGramsItem: PreparedOrderItem | null =
      extraGrams > 0
        ? {
            productId: null,
            essenceId: null,
            bottleId: null,
            itemType: "SERVICE",
            itemName: "Gramos extra",
            quantity: extraGrams,
            oz: null,
            mlQuantity: null,
            unitPrice: GRAM_PRICE,
            subtotal: GRAM_PRICE * extraGrams,
            freeShipping: false,
          }
        : null;
    if (extraGramsItem) prepared.push(extraGramsItem);

    const discountLines: OrderDiscountLine[] = [];
    const manualDiscount = Number(input.discount ?? 0);
    if (!Number.isFinite(manualDiscount) || manualDiscount < 0) {
      throw AppError.badRequest("discount must be zero or greater");
    }
    if (manualDiscount > 0) {
      discountLines.push({
        type: "MANUAL",
        percentage: 0,
        amount: Math.round(manualDiscount),
        description: "Descuento manual POS",
      });
    }

    const quote = this.pricingService.calculateTotals(prepared, {
      deliveryType: "PICKUP",
      extraDiscounts: discountLines,
    });

    const customerUserId = input.userId || input.sellerId;
    const orderNumber = await generateOrderNumber();

    const order = await prisma.$transaction(async (tx) => {
      for (const item of prepared) {
        if (item.itemType === "SERVICE") continue;

        if (item.itemType === "ESSENCE") {
          const mlOut = (item.mlQuantity ?? 0) * item.quantity;
          const updated = await tx.essence.updateMany({
            where: { id: item.essenceId!, stockMl: { gte: mlOut } },
            data: { stockMl: { decrement: mlOut } },
          });
          if (updated.count === 0) {
            throw AppError.badRequest(`Stock insuficiente de "${item.itemName}".`);
          }
        } else if (item.mlQuantity) {
          if (item.essenceId) {
            const mlOut = getEssenceMlFromProductMl(item.mlQuantity) * item.quantity;
            const updated = await tx.essence.updateMany({
              where: { id: item.essenceId, stockMl: { gte: mlOut } },
              data: { stockMl: { decrement: mlOut } },
            });
            if (updated.count === 0) {
              throw AppError.badRequest(
                `Stock insuficiente de esencia para "${item.itemName}".`,
              );
            }
          }
          if (item.bottleId) {
            const bottle = await tx.bottle.updateMany({
              where: { id: item.bottleId, stockUnits: { gte: item.quantity } },
              data: { stockUnits: { decrement: item.quantity } },
            });
            if (bottle.count === 0) {
              throw AppError.badRequest(
                `Stock insuficiente de frascos para "${item.itemName}".`,
              );
            }
          }
        } else {
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId!,
              stockUnits: { gte: item.quantity },
            },
            data: { stockUnits: { decrement: item.quantity } },
          });
          if (updated.count === 0) {
            throw AppError.badRequest(`Stock insuficiente de "${item.itemName}".`);
          }
        }
      }

      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: customerUserId,
          createdById: input.sellerId,
          type: (input.isRefill ? "REFILL" : "IN_STORE") as any,
          status: "DELIVERED",
          saleChannel: "IN_STORE",
          paymentMethod: input.paymentMethod as any,
          walkInClient: input.walkInClientName || null,
          walkInClientEmail: input.walkInClientEmail || null,
          walkInClientPhone: input.walkInClientPhone || null,
          notes: input.notes,
          subtotal: quote.subtotal,
          discount: quote.discount,
          deliveryFee: 0,
          total: quote.total,
          items: {
            create: prepared.map((item) => ({
              productId: item.productId,
              essenceId: item.essenceId,
              itemType: item.itemType as any,
              itemName: item.itemName,
              quantity: item.quantity,
              oz: item.oz,
              mlQuantity: item.mlQuantity,
              unitPrice: item.unitPrice,
              subtotal: item.subtotal,
            })),
          },
          discounts: quote.discounts.length
            ? {
                create: quote.discounts.map((discount) => ({
                  type: discount.type as any,
                  percentage: discount.percentage,
                  amount: discount.amount,
                  description: discount.description,
                })),
              }
            : undefined,
          payment: {
            create: {
              method: input.paymentMethod as any,
              status: "CONFIRMED",
              amount: quote.total,
              confirmedById: input.sellerId,
              confirmedAt: new Date(),
            },
          },
        },
        include: {
          items: { include: { product: true } },
          user: { select: { id: true, name: true, phone: true, email: true } },
          payment: true,
          discounts: true,
        },
      });

      for (const item of prepared) {
        if (item.itemType === "SERVICE") continue;
        if (item.itemType === "ESSENCE") {
          await tx.essenceMovement.create({
            data: {
              essenceId: item.essenceId!,
              type: "OUT",
              ml: (item.mlQuantity ?? 0) * item.quantity,
              reason: "SALE",
              reference: `order:${newOrder.id}`,
            },
          });
        } else if (item.mlQuantity) {
          if (item.essenceId) {
            await tx.essenceMovement.create({
              data: {
                essenceId: item.essenceId,
                type: "OUT",
                ml: getEssenceMlFromProductMl(item.mlQuantity) * item.quantity,
                reason: "SALE",
                reference: `order:${newOrder.id}`,
              },
            });
          }
          if (item.bottleId) {
            await tx.bottleMovement.create({
              data: {
                bottleId: item.bottleId,
                type: "OUT",
                quantity: item.quantity,
                reason: "SALE",
                reference: `order:${newOrder.id}`,
              },
            });
          }
        } else {
          await tx.productMovement.create({
            data: {
              productId: item.productId!,
              type: "OUT",
              quantity: item.quantity,
              reason: "SALE",
              reference: `order:${newOrder.id}`,
            },
          });
        }
      }

      return newOrder;
    });

    let tokenIssued = false;
    if (input.userId) {
      try {
        const token = await this.gameTokenService.issueToken(input.userId, order.id);
        tokenIssued = token !== null;
      } catch (error) {
        logger.warn("Error emitiendo ficha en venta POS", {
          orderId: order.id,
          error,
        });
      }
      try {
        await this.earnPointsUseCase.execute(order.id, input.userId);
      } catch (error) {
        logger.warn("Error acreditando puntos en POS", { orderId: order.id, error });
      }
      try {
        await this.earnGramUseCase.execute(order.id, input.userId);
      } catch (error) {
        logger.warn("Error acreditando gramos en POS", { orderId: order.id, error });
      }
    }

    const issueResult = await this.saleInvoiceService.issueAndSend(order.id, {
      emailTo: input.userId
        ? undefined
        : (input.walkInClientEmail ?? null),
      awaitEmail: false,
    });

    logger.info("POS sale completed", {
      orderId: order.id,
      orderNumber,
      total: quote.total,
      paymentMethod: input.paymentMethod,
      saleChannel: "IN_STORE",
      clientRegistered: Boolean(input.userId),
    });

    return {
      order,
      invoice: issueResult.invoice,
      tokenIssued,
    };
  }
}
