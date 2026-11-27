/**
 * Controlador de ordenes.
 * Delega la creacion al CreateOrderUseCase y las consultas al repo directo.
 * El userId se extrae del JWT decodificado (req.userId).
 */

// Request, Response, NextFunction - Tipos base de Express.
import { Request, Response, NextFunction } from "express";

// CreateOrderUseCase - Caso de uso que orquesta la creacion completa.
import { CreateOrderUseCase } from "../../application/usecases/CreateOrderUseCase";

// IOrderRepository - Para consultas de lectura de ordenes.
import { IOrderRepository } from "../../domain/repositories/IOrderRepository";

// AppError - Para lanzar 404 si la orden no existe.
import { AppError } from "../../utils/AppError";

// param - Helper de Express 5 para extraer params.
import { param } from "../../utils/param";

// EarnPointsAfterOrderUseCase - Acredita puntos al marcar una orden como entregada.
import { EarnPointsAfterOrderUseCase } from "../../application/usecases/EarnPointsAfterOrderUseCase";
import { EarnGramAfterOrderUseCase } from "../../application/usecases/EarnGramAfterOrderUseCase";

// IOrderStatusHistoryRepository - Registra el log inmutable de transiciones de estado.
import { IOrderStatusHistoryRepository } from "../../domain/repositories/IOrderStatusHistoryRepository";

// IEmailService - Envia notificaciones de cambio de estado al cliente.
import { IEmailService } from "../../application/services/IEmailService";

// OrderStatus - Enum de dominio necesario para el mapa de transiciones validas.
import { OrderStatus } from "../../domain/entities/Order";

// logger - Para registrar fallos no bloqueantes en el flujo de fidelizacion.
import logger from "../../utils/logger";
import prisma from "../../config/database";
import { getEssenceMlFromProductMl } from "../../config/pricing";

// SaleInvoiceService - Genera la factura propia al confirmar el pago.
import { SaleInvoiceService } from "../../application/services/SaleInvoiceService";

// GameTokenService - Emite ficha de juego al confirmar el pago (PAID).
import { GameTokenService } from "../../application/services/GameTokenService";
import { PricingService } from "../../application/services/PricingService";
import { LoyaltyService } from "../../application/services/LoyaltyService";

export class OrderController {
  constructor(
    private readonly createOrderUseCase: CreateOrderUseCase,
    private readonly orderRepo: IOrderRepository,
    private readonly earnPointsUseCase: EarnPointsAfterOrderUseCase,
    private readonly earnGramUseCase: EarnGramAfterOrderUseCase,
    private readonly orderStatusHistoryRepo: IOrderStatusHistoryRepository,
    private readonly emailService: IEmailService,
    private readonly pricingService: PricingService,
    private readonly loyaltyService: LoyaltyService,
    private readonly saleInvoiceService?: SaleInvoiceService,
    private readonly gameTokenService?: GameTokenService,
  ) {}

  /** POST /orders - Crea una orden (userId viene del JWT en el middleware). */
  create = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.userId;
      const result = await this.createOrderUseCase.execute({
        userId,
        walkInClientName: req.body.walkInClientName,
        walkInClientEmail: req.body.walkInClientEmail,
        walkInClientPhone: req.body.walkInClientPhone,
        type: req.body.type || "ONLINE",
        paymentMethod: req.body.paymentMethod,
        notes: req.body.notes,
        items: req.body.items ?? req.body.products,
        deliveryType: req.body.deliveryType,
        deliveryAddress: req.body.deliveryAddress,
        pointsToRedeem: userId ? req.body.pointsToRedeem : undefined,
      });
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  };

  /** POST /orders/quote - Cotiza items y descuentos sin crear la orden. */
  quote = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const deliveryType = (req.body.deliveryType ?? "PICKUP") as "PICKUP" | "DELIVERY";
      if (deliveryType === "DELIVERY") {
        const address = String(req.body.deliveryAddress ?? "").trim();
        if (address.length < 10) {
          throw AppError.badRequest("Delivery address is required");
        }
      }

      const items = await this.pricingService.prepareItems(
        req.body.items ?? req.body.products,
      );
      let loyaltyDiscountPct = 0;
      if (req.userId) {
        const account = await this.loyaltyService.getOrCreateAccount(req.userId);
        loyaltyDiscountPct = account.discountPct;
      }
      let extraDiscounts: any[] = [];
      if (req.userId && req.body.pointsToRedeem) {
        const account = await this.loyaltyService.getOrCreateAccount(req.userId);
        const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
        const productBase = items
          .filter((item) => item.itemType === "PRODUCT")
          .reduce((sum, item) => sum + item.subtotal, 0);
        const redemption = this.loyaltyService.calculateOrderPointsRedemption(
          account,
          Number(req.body.pointsToRedeem),
          subtotal,
          productBase,
        );
        if (redemption.discountAmount > 0) {
          extraDiscounts = [{
            type: "POINTS_REDEEM",
            percentage: 0,
            amount: redemption.discountAmount,
            description: `${redemption.pointsUsed} puntos canjeados`,
          }];
        }
      }
      const quote = this.pricingService.calculateTotals(items, {
        deliveryType,
        loyaltyDiscountPct,
        extraDiscounts,
      });
      res.json({ success: true, data: quote });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /orders - Lista ordenes (admin) con filtros opcionales.
   * Query params: channel (ECOMMERCE|IN_STORE), status, from, to, page, limit.
   */
  getAll = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { channel, status, search, from, to, page, limit } =
        req.query as Record<string, string | undefined>;
      const pageNum = Math.max(1, Number.parseInt(page ?? "1", 10) || 1);
      const limitNum = Math.min(
        100,
        Math.max(1, Number.parseInt(limit ?? "50", 10) || 50),
      );
      const statuses = [
        "PENDING",
        "PAID",
        "PREPARING",
        "READY",
        "SHIPPED",
        "DELIVERED",
        "CANCELLED",
      ];
      const { data, total } = await this.orderRepo.findAllFiltered({
        channel:
          channel === "ECOMMERCE" || channel === "IN_STORE" ? channel : undefined,
        status: status && statuses.includes(status) ? status : undefined,
        search,
        from,
        to,
        page: pageNum,
        limit: limitNum,
      });
      res.json({
        success: true,
        data: { orders: data, total, page: pageNum, limit: limitNum },
      });
    } catch (error) {
      next(error);
    }
  };

  /** GET /orders/:id - Detalle de una orden con relaciones. Solo propietario o ADMIN. */
  getById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const order = await this.orderRepo.findById(param(req, "id"));
      if (!order) {
        throw AppError.notFound("Order not found");
      }
      const requesterId = req.userId as string | undefined;
      const requesterRole = req.userRole as string | undefined;
      const isGuestOrder = order.userId == null;
      if (!isGuestOrder && requesterRole !== "ADMIN" && order.userId !== requesterId) {
        throw AppError.forbidden("You do not have access to this order");
      }
      res.json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  };

  /** GET /orders/user/:userId - Ordenes de un usuario especifico. */
  getByUser = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
    // Si no hay param userId en la URL (ej: /my-orders), usar el del JWT
    const userId =
      (req.params.userId as string) || req.userId!;
      const orders = await this.orderRepo.findByUserId(userId);
      res.json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  };

  /** PATCH /orders/:id/status - Cambia estado del pedido con validacion de transicion. */
  updateStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const orderId = param(req, "id");
      const newStatus = req.body.status as OrderStatus;
      const changedById = req.userId as string;

      /**
       * Mapa de transiciones validas por estado actual.
       *
       * WHY: El flujo de un pedido es secuencial y cada etapa tiene
       * precondiciones de negocio (el pago debe confirmarse antes de
       * preparar; preparar antes de despachar, etc.). Permitir saltos
       * arbitrarios romperia la integridad del proceso y podria habilitar
       * entregas sin pago o devoluciones de inventario incorrectas.
       *
       * Quien puede ejecutar transiciones: roles ADMIN y SELLER.
       * - PENDING  -> PAID:       Admin confirma pago manualmente (Nequi/Bancolombia).
       * - PENDING  -> CANCELLED:  El cliente o admin cancela antes de pagar.
       * - PAID     -> READY:      Pedido listo para ser recogido o despachado.
       * - PAID     -> CANCELLED:  Cancelacion antes de marcar como listo.
       * - READY    -> DELIVERED:  El pedido fue entregado exitosamente al cliente.
       * - DELIVERED, CANCELLED:   Estados terminales; no admiten nueva transicion.
       * - SHIPPED, PREPARING:     Estados legados sin transiciones activas.
       */
      const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
        [OrderStatus.PENDING]:    [OrderStatus.PAID, OrderStatus.CANCELLED],
        [OrderStatus.PAID]:       [OrderStatus.READY, OrderStatus.CANCELLED],
        [OrderStatus.READY]:      [OrderStatus.DELIVERED],
        [OrderStatus.PREPARING]:  [],  // Estado legado; sin transiciones activas.
        [OrderStatus.SHIPPED]:    [],  // Estado legado; sin transiciones activas.
        [OrderStatus.DELIVERED]:  [],  // Estado terminal.
        [OrderStatus.CANCELLED]:  [],  // Estado terminal.
      };

      // -- Paso 1: Obtener el pedido actual para validar la transicion.
      // findById incluye la relacion 'user' con email y nombre para las notificaciones.
      const currentOrder = await this.orderRepo.findById(orderId);
      if (!currentOrder) {
        throw AppError.notFound("Order not found");
      }

      // -- Paso 2: Validar que la transicion solicitada es permitida.
      // Si el nuevo estado no esta en la lista de transiciones validas desde
      // el estado actual, se rechaza con 422 Unprocessable Entity para
      // indicar que la solicitud es semanticamente invalida (no un error de
      // formato, sino de logica de negocio).
      const allowed = VALID_TRANSITIONS[currentOrder.status as OrderStatus];
      if (!allowed.includes(newStatus)) {
        throw new AppError(
          `Invalid status transition: ${currentOrder.status} -> ${newStatus}. Allowed: [${allowed.join(", ") || "none"}]`,
          422
        );
      }

      // -- Paso 3: Actualizar estado, historial y pago en una transaccion.
      const updatedOrder = await prisma.$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id: orderId, status: currentOrder.status as any },
          data: { status: newStatus as any },
        });
        if (changed.count === 0) {
          throw AppError.conflict("Order status changed by another request");
        }

        await tx.orderStatusHistory.create({
          data: {
            orderId,
            fromStatus: currentOrder.status as any,
            toStatus: newStatus as any,
            changedById,
            notes: req.body.notes,
          },
        });

        if (newStatus === OrderStatus.PAID) {
          await tx.payment.updateMany({
            where: { orderId, status: "PENDING" },
            data: {
              status: "CONFIRMED",
              confirmedById: changedById,
              confirmedAt: new Date(),
            },
          });
        }

        if (newStatus === OrderStatus.CANCELLED) {
          for (const item of currentOrder.items ?? []) {
            const reference = `order-cancel:${orderId}`;
            if (item.itemType === "ESSENCE" && item.essenceId) {
              const ml = (item.mlQuantity ?? 0) * item.quantity;
              await tx.essence.update({
                where: { id: item.essenceId },
                data: { stockMl: { increment: ml } },
              });
              await tx.essenceMovement.create({
                data: {
                  essenceId: item.essenceId,
                  type: "IN",
                  ml,
                  reason: "RETURN",
                  reference,
                },
              });
            } else if (item.mlQuantity && item.essenceId) {
              const ml = getEssenceMlFromProductMl(item.mlQuantity) * item.quantity;
              await tx.essence.update({
                where: { id: item.essenceId },
                data: { stockMl: { increment: ml } },
              });
              await tx.essenceMovement.create({
                data: {
                  essenceId: item.essenceId,
                  type: "IN",
                  ml,
                  reason: "RETURN",
                  reference,
                },
              });
              if (item.product?.bottleId) {
                await tx.bottle.update({
                  where: { id: item.product.bottleId },
                  data: { stockUnits: { increment: item.quantity } },
                });
                await tx.bottleMovement.create({
                  data: {
                    bottleId: item.product.bottleId,
                    type: "IN",
                    quantity: item.quantity,
                    reason: "RETURN",
                    reference,
                  },
                });
              }
            } else if (item.itemType === "PRODUCT" && item.productId) {
              await tx.product.update({
                where: { id: item.productId },
                data: { stockUnits: { increment: item.quantity } },
              });
              await tx.productMovement.create({
                data: {
                  productId: item.productId,
                  type: "IN",
                  quantity: item.quantity,
                  reason: "RETURN",
                  reference,
                },
              });
            }
          }

          await tx.payment.updateMany({
            where: { orderId, status: "CONFIRMED" },
            data: { status: "REFUNDED", confirmedAt: new Date() },
          });
          await tx.payment.updateMany({
            where: { orderId, status: "PENDING" },
            data: { status: "FAILED" },
          });
          await tx.gameToken.updateMany({
            where: { orderId, status: "PENDING" },
            data: { status: "EXPIRED" },
          });
        }

        return tx.order.findUnique({
          where: { id: orderId },
          include: { items: true, payment: true },
        });
      });
      if (!updatedOrder) {
        throw AppError.notFound("Order not found");
      }

      // -- Paso 5: Acciones disparadas por el nuevo estado.

      // 5a. DELIVERED: hooks post-entrega (puntos y gramos) sin bloquear la respuesta.
      if (newStatus === OrderStatus.DELIVERED && currentOrder.userId) {
        const pointsUC = this.earnPointsUseCase;
        const gramUC = this.earnGramUseCase;
        const userId = currentOrder.userId;

        setImmediate(async () => {
          try {
            await pointsUC.execute(orderId, userId);
          } catch (err) {
            logger.error("Error post-delivery points hook", { orderId, err });
          }
          try {
            await gramUC.execute(orderId, userId);
          } catch (err) {
            logger.error("Error post-delivery grams hook", { orderId, err });
          }
        });
      }

      // 5b. PAID: emitir factura propia y ficha de juego.
      if (newStatus === OrderStatus.PAID) {
        const tokenSvc = this.gameTokenService;
        const invoiceSvc = this.saleInvoiceService;
        const userId = currentOrder.userId;

        setImmediate(async () => {
          try {
            if (invoiceSvc) {
              await invoiceSvc.issueAndSend(orderId, { awaitEmail: false });
            }
          } catch (err) {
            logger.warn("Failed to issue sale invoice on PAID", { orderId, error: err });
          }

          if (tokenSvc && userId) {
            try {
              await tokenSvc.issueToken(userId, orderId);
              logger.info("Game token issued on PAID", { orderId, userId });
            } catch (err) {
              logger.warn("Failed to issue game token on PAID", { orderId, error: err });
            }
          }
        });

        logger.info("Order paid", { orderId, orderNumber: currentOrder.orderNumber });
      }

      // 5d. Email: notificar al cliente sin bloquear la respuesta al operador.
      const destination =
        currentOrder.walkInClientEmail ?? currentOrder.user?.email;
      if (destination) {
        void this.emailService
          .sendOrderStatusUpdate(destination, {
            orderNumber:
              currentOrder.orderNumber ??
              currentOrder.id.slice(0, 8).toUpperCase(),
            newStatus,
            clientName:
              currentOrder.walkInClient ??
              currentOrder.user?.name ??
              "Cliente",
          })
          .catch((emailErr) => {
            logger.warn("Failed to send order status update email", {
              orderId,
              error: emailErr,
            });
          });
      }

      res.json({ success: true, data: updatedOrder });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /orders/:id/history - Historial completo de transiciones de estado.
   *
   * WHY: Proporciona transparencia al cliente sobre el avance de su pedido
   * y sirve como pista de auditoria para el equipo administrativo. Solo
   * el dueno del pedido o un ADMIN pueden consultar este historial para
   * proteger la privacidad de los datos operacionales.
   */
  getOrderHistory = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const orderId = param(req, "id");
      const requesterId = req.userId as string | undefined;
      const requesterRole = req.userRole as string | undefined;

      // Verificar que el pedido existe antes de chequear permisos.
      const order = await this.orderRepo.findById(orderId);
      if (!order) {
        throw AppError.notFound("Order not found");
      }

      // El dueno o un ADMIN pueden ver el historial. Las ordenes invitadas
      // se consultan con su UUID (no adivinable) desde el seguimiento publico.
      const isGuestOrder = order.userId == null;
      if (!isGuestOrder && requesterRole !== "ADMIN" && order.userId !== requesterId) {
        throw AppError.forbidden("You do not have access to this order's history");
      }

      const history = await this.orderStatusHistoryRepo.findByOrderId(orderId);
      res.json({ success: true, data: history });
    } catch (error) {
      next(error);
    }
  };
}
