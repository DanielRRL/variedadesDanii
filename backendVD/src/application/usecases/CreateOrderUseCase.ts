/**
 * Caso de uso: crear una orden de e-commerce.
 * El precio se calcula siempre en el backend con PricingService y el stock
 * se descuenta de forma atomica dentro de la misma transaccion.
 */

import { LoyaltyService } from "../services/LoyaltyService";
import {
  DeliveryType,
  PricingItemInput,
  PricingService,
} from "../services/PricingService";
import { AppError } from "../../utils/AppError";
import { IUserRepository } from "../../domain/repositories/IUserRepository";
import { IEmailService } from "../services/IEmailService";
import logger from "../../utils/logger";
import prisma from "../../config/database";
import { getEssenceMlFromProductMl } from "../../config/pricing";
import { generateOrderNumber } from "../../utils/orderNumber";

export interface CreateOrderInput {
  userId?: string;
  walkInClientName?: string;
  walkInClientEmail?: string;
  walkInClientPhone?: string;
  type?: string;
  paymentMethod: string;
  notes?: string;
  items: PricingItemInput[];
  deliveryType?: DeliveryType;
  deliveryAddress?: string;
  pointsToRedeem?: number;
}

export class CreateOrderUseCase {
  constructor(
    private readonly pricingService: PricingService,
    private readonly loyaltyService: LoyaltyService,
    private readonly userRepo: IUserRepository,
    private readonly emailService: IEmailService,
  ) {}

  async execute(input: CreateOrderInput): Promise<any> {
    const deliveryType: DeliveryType = input.deliveryType ?? "PICKUP";
    if (deliveryType === "DELIVERY") {
      const address = (input.deliveryAddress ?? "").trim();
      if (address.length < 10) {
        throw AppError.badRequest("Delivery address is required");
      }
    }

    if (!input.userId) {
      const guestName = (input.walkInClientName ?? "").trim();
      const guestEmail = (input.walkInClientEmail ?? "").trim();
      const guestPhone = (input.walkInClientPhone ?? "").trim();
      if (guestName.length < 3 || !guestEmail || guestPhone.length < 7) {
        throw AppError.badRequest(
          "Guest orders require name, email and phone.",
        );
      }
    }

    const prepared = await this.pricingService.prepareItems(input.items);
    const loyalty = input.userId
      ? await this.loyaltyService.getOrCreateAccount(input.userId)
      : null;

    const subtotal = prepared.reduce((sum, item) => sum + item.subtotal, 0);
    const productBase = prepared
      .filter((item) => item.itemType === "PRODUCT")
      .reduce((sum, item) => sum + item.subtotal, 0);
    const pointsRedemption = loyalty
      ? this.loyaltyService.calculateOrderPointsRedemption(
          loyalty,
          Number(input.pointsToRedeem ?? 0),
          subtotal,
          productBase,
        )
      : { pointsUsed: 0, discountAmount: 0 };
    const extraDiscounts = pointsRedemption.discountAmount > 0
      ? [{
          type: "POINTS_REDEEM" as const,
          percentage: 0,
          amount: pointsRedemption.discountAmount,
          description: `${pointsRedemption.pointsUsed} puntos canjeados`,
        }]
      : [];
    const quote = this.pricingService.calculateTotals(prepared, {
      deliveryType,
      loyaltyDiscountPct: loyalty?.discountPct ?? 0,
      extraDiscounts,
    });

    const orderNumber = await generateOrderNumber();

    const order = await prisma.$transaction(async (tx) => {
      for (const item of prepared) {
        if (item.itemType === "ESSENCE") {
          const mlOut = (item.mlQuantity ?? 0) * item.quantity;
          const updated = await tx.essence.updateMany({
            where: { id: item.essenceId!, stockMl: { gte: mlOut } },
            data: { stockMl: { decrement: mlOut } },
          });
          if (updated.count === 0) {
            throw AppError.badRequest(
              `Stock insuficiente de "${item.itemName}".`,
            );
          }
        } else if (item.mlQuantity) {
          const mlOut = getEssenceMlFromProductMl(item.mlQuantity) * item.quantity;
          if (item.essenceId) {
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
              where: {
                id: item.bottleId,
                stockUnits: { gte: item.quantity },
              },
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
            throw AppError.badRequest(
              `Stock insuficiente de "${item.itemName}".`,
            );
          }
        }
      }

      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: input.userId ?? null,
          walkInClient: input.userId ? null : input.walkInClientName?.trim(),
          walkInClientEmail: input.userId ? null : input.walkInClientEmail?.trim(),
          walkInClientPhone: input.userId ? null : input.walkInClientPhone?.trim(),
          type: (input.type ?? "ONLINE") as any,
          paymentMethod: input.paymentMethod as any,
          notes: input.notes,
          subtotal: quote.subtotal,
          discount: quote.discount,
          total: quote.total,
          deliveryType,
          deliveryAddress:
            deliveryType === "DELIVERY"
              ? (input.deliveryAddress ?? "").trim()
              : null,
          deliveryFee: quote.deliveryFee,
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
              status: "PENDING",
              amount: quote.total,
            },
          },
        },
        include: {
          items: { include: { product: true } },
          payment: true,
          discounts: true,
        },
      });

      if (loyalty && pointsRedemption.pointsUsed > 0) {
        const deducted = await tx.loyaltyAccount.updateMany({
          where: { id: loyalty.id!, points: { gte: pointsRedemption.pointsUsed } },
          data: { points: { decrement: pointsRedemption.pointsUsed } },
        });
        if (deducted.count === 0) {
          throw AppError.badRequest("Insufficient points.");
        }
        await tx.loyaltyTransaction.create({
          data: {
            accountId: loyalty.id!,
            type: "REDEEM",
            points: -pointsRedemption.pointsUsed,
            reason: "Puntos canjeados como descuento en orden",
            referenceId: newOrder.id,
          },
        });
      }

      // Movimientos de inventario como auditoria de los saldos ya descontados.
      for (const item of prepared) {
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

    logger.info("Order created", {
      orderId: order.id,
      orderNumber,
      total: quote.total,
      paymentMethod: input.paymentMethod,
    });

    void (async () => {
      try {
        const user = input.userId
          ? await this.userRepo.findById(input.userId)
          : null;
        const destination = user?.email ?? input.walkInClientEmail?.trim();
        if (destination) {
          await this.emailService.sendOrderConfirmation(destination, {
            orderNumber,
            items: prepared.map((item) => ({
              name: item.itemName,
              qty: item.quantity,
              price: item.unitPrice,
            })),
            total: quote.total,
            discounts: quote.discount,
          });
        }
      } catch (error) {
        logger.warn("Order confirmation email failed", {
          orderId: order.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();

    return { order, quote };
  }
}
