/**
 * Pagos manuales. No existe pasarela: el admin confirma, rechaza o
 * reembolsa con referencia y notas para mantener trazabilidad.
 */

import { Request, Response, NextFunction } from "express";
import { IPaymentRepository } from "../../domain/repositories/IPaymentRepository";
import { IOrderRepository } from "../../domain/repositories/IOrderRepository";
import { SaleInvoiceService } from "../../application/services/SaleInvoiceService";
import { GameTokenService } from "../../application/services/GameTokenService";
import prisma from "../../config/database";
import { AppError } from "../../utils/AppError";
import { param } from "../../utils/param";
import logger from "../../utils/logger";

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "FAILED"],
  CONFIRMED: ["REFUNDED"],
  FAILED: ["CONFIRMED"],
  REFUNDED: [],
};

export class PaymentController {
  constructor(
    private readonly paymentRepo: IPaymentRepository,
    private readonly orderRepo: IOrderRepository,
    private readonly saleInvoiceService: SaleInvoiceService,
    private readonly gameTokenService: GameTokenService,
  ) {}

  /** GET /payments/order/:orderId */
  getByOrder = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const orderId = param(req, "orderId");
      const requesterId = req.userId!;
      const requesterRole = req.userRole ?? "";

      if (requesterRole !== "ADMIN") {
        const order = await this.orderRepo.findById(orderId);
        if (!order || order.userId !== requesterId) {
          throw AppError.forbidden("You can only view payments for your own orders.");
        }
      }

      const payment = await this.paymentRepo.findByOrderId(orderId);
      res.json({ success: true, data: payment });
    } catch (error) {
      next(error);
    }
  };

  /** PATCH /payments/:id/status - Revision manual del pago. Solo ADMIN. */
  updateStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const paymentId = param(req, "id");
      const adminId = req.userId as string;
      const newStatus = String(req.body.status);
      const reference =
        typeof req.body.reference === "string" ? req.body.reference : undefined;
      const notes = typeof req.body.notes === "string" ? req.body.notes : undefined;

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { order: true },
      });
      if (!payment) {
        throw AppError.notFound("Payment not found");
      }
      if (payment.status === newStatus) {
        res.json({ success: true, data: payment });
        return;
      }
      const allowed = ALLOWED_TRANSITIONS[payment.status] ?? [];
      if (!allowed.includes(newStatus)) {
        throw AppError.badRequest(
          `Invalid payment transition: ${payment.status} -> ${newStatus}`,
        );
      }

      let orderBecamePaid = false;
      const updated = await prisma.$transaction(async (tx) => {
        const nextPayment = await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: newStatus as any,
            reference: reference ?? payment.reference,
            notes: notes ?? payment.notes,
            ...(newStatus === "CONFIRMED" && {
              confirmedById: adminId,
              confirmedAt: new Date(),
            }),
          },
        });

        if (newStatus === "CONFIRMED" && payment.order.status === "PENDING") {
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: "PAID" },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: payment.orderId,
              fromStatus: "PENDING",
              toStatus: "PAID",
              changedById: adminId,
              notes: notes ?? "Pago confirmado manualmente",
            },
          });
          orderBecamePaid = true;
        }

        return nextPayment;
      });

      if (orderBecamePaid) {
        setImmediate(async () => {
          try {
            await this.saleInvoiceService.issueAndSend(payment.orderId, { awaitEmail: false });
          } catch (error) {
            logger.warn("Failed to issue invoice after payment confirmation", {
              paymentId,
              error,
            });
          }
          if (payment.order.userId) {
            try {
              await this.gameTokenService.issueToken(
                payment.order.userId,
                payment.orderId,
              );
            } catch (error) {
              logger.warn("Failed to issue game token after payment confirmation", {
                paymentId,
                error,
              });
            }
          }
        });
      }

      logger.info("Payment status updated manually", {
        paymentId,
        orderId: payment.orderId,
        from: payment.status,
        to: newStatus,
        adminId,
      });

      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  };
}
