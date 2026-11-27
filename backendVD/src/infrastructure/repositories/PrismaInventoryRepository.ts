/**
 * Implementacion del repositorio de inventario con Prisma.
 * El stock se calcula sumando movimientos IN menos movimientos OUT
 * (patron de event sourcing simplificado).
 * Maneja tres tipos de inventario:
 * - Esencias (ml): materia prima.
 * - Frascos (unidades): envases.
 * - Productos generales (unidades): accesorios y otros.
 * Incluye auditorias de inventario para conciliacion fisica.
 */

// prisma - Instancia singleton del cliente de base de datos.
import prisma from "../../config/database";

// IInventoryRepository - Contrato para operaciones de inventario.
import { IInventoryRepository } from "../../domain/repositories/IInventoryRepository";
import { AppError } from "../../utils/AppError";

export class PrismaInventoryRepository implements IInventoryRepository {

  // ---------------------------------------------------------------------------
  // Esencias (ml)
  // ---------------------------------------------------------------------------

  /** Stock actual de una esencia desde el saldo materializado. */
  async getEssenceStock(essenceId: string): Promise<number> {
    const essence = await prisma.essence.findUnique({
      where: { id: essenceId },
      select: { stockMl: true },
    });
    return essence?.stockMl ?? 0;
  }

  /** Registra un movimiento de esencia y actualiza el saldo atomicamente. */
  async createEssenceMovement(data: {
    essenceId: string;
    type: string;
    ml: number;
    reason: string;
    reference?: string;
  }): Promise<any> {
    return prisma.$transaction(async (tx) => {
      if (data.type === "IN") {
        const updated = await tx.essence.updateMany({
          where: { id: data.essenceId },
          data: { stockMl: { increment: data.ml } },
        });
        if (updated.count === 0) {
          throw AppError.notFound("Esencia no encontrada");
        }
      } else {
        const updated = await tx.essence.updateMany({
          where: { id: data.essenceId, stockMl: { gte: data.ml } },
          data: { stockMl: { decrement: data.ml } },
        });
        if (updated.count === 0) {
          throw AppError.badRequest(
            `Stock de esencia insuficiente. Solicitado: ${data.ml}ml`,
          );
        }
      }

      return tx.essenceMovement.create({
        data: {
          essenceId: data.essenceId,
          type: data.type as any,
          ml: data.ml,
          reason: data.reason as any,
          reference: data.reference,
        },
      });
    });
  }

  /** Historial de movimientos de una esencia, mas recientes primero. */
  async getEssenceMovements(essenceId: string): Promise<any[]> {
    return prisma.essenceMovement.findMany({
      where: { essenceId },
      orderBy: { createdAt: "desc" },
    });
  }

  // ---------------------------------------------------------------------------
  // Frascos (unidades)
  // ---------------------------------------------------------------------------

  /** Stock actual de un frasco desde el saldo materializado. */
  async getBottleStock(bottleId: string): Promise<number> {
    const bottle = await prisma.bottle.findUnique({
      where: { id: bottleId },
      select: { stockUnits: true },
    });
    return bottle?.stockUnits ?? 0;
  }

  /** Registra un movimiento de frascos y actualiza el saldo atomicamente. */
  async createBottleMovement(data: {
    bottleId: string;
    type: string;
    quantity: number;
    reason: string;
    reference?: string;
  }): Promise<any> {
    return prisma.$transaction(async (tx) => {
      if (data.type === "IN") {
        const updated = await tx.bottle.updateMany({
          where: { id: data.bottleId },
          data: { stockUnits: { increment: data.quantity } },
        });
        if (updated.count === 0) {
          throw AppError.notFound("Frasco no encontrado");
        }
      } else {
        const updated = await tx.bottle.updateMany({
          where: { id: data.bottleId, stockUnits: { gte: data.quantity } },
          data: { stockUnits: { decrement: data.quantity } },
        });
        if (updated.count === 0) {
          throw AppError.badRequest(
            `Stock de frascos insuficiente. Solicitado: ${data.quantity}`,
          );
        }
      }

      return tx.bottleMovement.create({
        data: {
          bottleId: data.bottleId,
          type: data.type as any,
          quantity: data.quantity,
          reason: data.reason as any,
          reference: data.reference,
        },
      });
    });
  }

  /** Historial de movimientos de un frasco, mas recientes primero. */
  async getBottleMovements(bottleId: string): Promise<any[]> {
    return prisma.bottleMovement.findMany({
      where: { bottleId },
      orderBy: { createdAt: "desc" },
    });
  }

  // ---------------------------------------------------------------------------
  // Productos generales (unidades) - Para ACCESSORY y GENERAL
  // ---------------------------------------------------------------------------

  /**
   * Calcula el stock actual de un producto general en unidades.
   * Solo aplica a productos de categoria ACCESSORY o GENERAL.
   * Los PERFUME no usan esta tabla; su stock se deriva de esencias y frascos.
   */
  async getProductStock(productId: string): Promise<number> {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { stockUnits: true },
    });
    return product?.stockUnits ?? 0;
  }

  /** Registra un movimiento de producto y actualiza el saldo atomicamente. */
  async createProductMovement(data: {
    productId: string;
    type: string;
    quantity: number;
    reason: string;
    reference?: string;
  }): Promise<any> {
    return prisma.$transaction(async (tx) => {
      if (data.type === "IN") {
        const updated = await tx.product.updateMany({
          where: { id: data.productId },
          data: { stockUnits: { increment: data.quantity } },
        });
        if (updated.count === 0) {
          throw AppError.notFound("Producto no encontrado");
        }
      } else {
        const updated = await tx.product.updateMany({
          where: { id: data.productId, stockUnits: { gte: data.quantity } },
          data: { stockUnits: { decrement: data.quantity } },
        });
        if (updated.count === 0) {
          throw AppError.badRequest(
            `Stock de producto insuficiente. Solicitado: ${data.quantity}`,
          );
        }
      }

      return tx.productMovement.create({
        data: {
          productId: data.productId,
          type: data.type as any,
          quantity: data.quantity,
          reason: data.reason as any,
          reference: data.reference,
        },
      });
    });
  }

  /** Historial de movimientos de un producto general, mas recientes primero. */
  async getProductMovements(productId: string): Promise<any[]> {
    return prisma.productMovement.findMany({
      where: { productId },
      orderBy: { createdAt: "desc" },
    });
  }

  // ---------------------------------------------------------------------------
  // Auditorias de inventario
  // ---------------------------------------------------------------------------

  /** Registra una auditoria de inventario (conciliacion fisico vs sistema). */
  async createInventoryAudit(data: {
    entityType: string;
    entityId: string;
    systemValue: number;
    physicalValue: number;
    difference: number;
    notes?: string;
    userId: string;
  }): Promise<any> {
    return prisma.inventoryAudit.create({
      data: {
        entityType: data.entityType as any,
        entityId: data.entityId,
        systemValue: data.systemValue,
        physicalValue: data.physicalValue,
        difference: data.difference,
        notes: data.notes,
        userId: data.userId,
      },
    });
  }

  /** Obtiene auditorias filtradas por tipo de entidad. */
  async getAuditsByEntityType(entityType: string): Promise<any[]> {
    return prisma.inventoryAudit.findMany({
      where: { entityType: entityType as any },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Obtiene todas las auditorias de una entidad especifica. */
  async getAuditsByEntityId(entityId: string): Promise<any[]> {
    return prisma.inventoryAudit.findMany({
      where: { entityId },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }
}
