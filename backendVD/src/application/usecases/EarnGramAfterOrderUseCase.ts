/**
 * Caso de uso: Acumular gramos tras entrega de pedido.
 * Disparado cuando un pedido pasa a status DELIVERED.
 * Es fire-and-forget: nunca debe bloquear la entrega del pedido.
 *
 * La ficha de juego se emite al confirmar el pago (PAID),
 * no en este caso de uso.
 *
 * Flujo:
 * 1. Recorrer cada item del pedido.
 * 2. Por cada producto con generatesGram=true: acumular GRAMS_PER_PURCHASE (1g).
 * 3. Incrementar totalPurchases en la billetera.
 */

// Repositorios.
import { IOrderRepository } from "../../domain/repositories/IOrderRepository";
import { IGramRepository } from "../../domain/repositories/IGramRepository";

// Servicios.
import { GramService, GRAMS_PER_PURCHASE } from "../services/GramService";

// Entidades.
import { GramSourceType } from "../../domain/entities/GramAccount";

// Logger.
import logger from "../../utils/logger";
import prisma from "../../config/database";

export class EarnGramAfterOrderUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly gramRepo: IGramRepository,
    private readonly gramService: GramService,
  ) {}

  /**
   * Ejecuta la acumulacion de gramos tras la entrega del pedido.
   * Todo el flujo esta envuelto en try/catch para no bloquear
   * el cambio de estado del pedido (fire-and-forget).
   *
   * @param orderId - UUID del pedido entregado.
   * @param userId  - UUID del usuario que recibio el pedido.
   */
  async execute(orderId: string, userId: string): Promise<void> {
    try {
      // Paso 1: Obtener el pedido con sus items
      const order = await this.orderRepo.findById(orderId);
      if (!order || !order.items) {
        logger.warn("EarnGramAfterOrderUseCase: pedido no encontrado o sin items", { orderId });
        return;
      }
      if (order.gramsAwardedAt) {
        logger.info("EarnGramAfterOrderUseCase: gramos ya acreditados", { orderId });
        return;
      }

      // Paso 2: Contar productos que generan gramos
      let gramEligibleCount = 0;
      for (const item of order.items) {
        if (item.itemType === "PRODUCT" && item.product?.generatesGram) {
          gramEligibleCount += item.quantity;
        }
      }

      // Paso 3: Acumular gramos (1g por unidad de producto elegible)
      if (gramEligibleCount > 0) {
        const totalGrams = gramEligibleCount * GRAMS_PER_PURCHASE;
        await this.gramService.earnGrams(userId, {
          sourceType:  GramSourceType.PRODUCT_PURCHASE,
          grams:       totalGrams,
          description: `Compra entregada: ${gramEligibleCount} producto(s) elegible(s) del pedido`,
          referenceId: orderId,
        });
      }

      // Paso 4: Incrementar totalPurchases en la billetera
      const account = await this.gramService.getOrCreateAccount(userId);
      await this.gramRepo.incrementTotalPurchases(account.id!);
      await prisma.order.update({
        where: { id: orderId },
        data: { gramsAwardedAt: new Date() },
      });

      // Progreso de reto semanal: una compra entregada cuenta una vez.
      const now = new Date();
      const challenge = await prisma.weeklyChallenge.findFirst({
        where: {
          active: true,
          weekStart: { lte: now },
          weekEnd: { gte: now },
        },
        orderBy: { weekStart: "desc" },
      });
      if (challenge) {
        const progress = await prisma.userChallengeProgress.upsert({
          where: {
            userId_challengeId: { userId, challengeId: challenge.id },
          },
          create: {
            userId,
            challengeId: challenge.id,
            purchasesCount: 1,
          },
          update: { purchasesCount: { increment: 1 } },
        });
        if (
          !progress.completed &&
          progress.purchasesCount >= challenge.requiredPurchases
        ) {
          const completed = await prisma.userChallengeProgress.updateMany({
            where: { id: progress.id, completed: false },
            data: { completed: true, completedAt: new Date() },
          });
          if (completed.count === 1) {
            await this.gramService.earnGrams(userId, {
              sourceType: GramSourceType.WEEKLY_CHALLENGE,
              grams: challenge.gramReward,
              description: `Reto completado: ${challenge.description}`,
              referenceId: `challenge:${challenge.id}`,
            });
          }
        }
      }

      logger.info("EarnGramAfterOrderUseCase completado", {
        orderId,
        userId,
        gramEligibleCount,
      });
    } catch (error) {
      // Fire-and-forget: loguear error pero no relanzar
      logger.error("Error en EarnGramAfterOrderUseCase (no bloquea entrega)", {
        orderId,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
