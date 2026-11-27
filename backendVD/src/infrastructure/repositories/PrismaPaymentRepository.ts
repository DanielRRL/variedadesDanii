/**
 * Implementacion del repositorio de pagos con Prisma.
 * Cada orden tiene un unico pago (relacion 1:1).
 * Los metodos soportan Nequi, Daviplata, Bancolombia y efectivo.
 */

// prisma - Instancia singleton del cliente de base de datos.
import prisma from "../../config/database";

// IPaymentRepository - Contrato para operaciones de pago.
import { IPaymentRepository } from "../../domain/repositories/IPaymentRepository";

export class PrismaPaymentRepository implements IPaymentRepository {
  /** Crea un registro de pago asociado a una orden. */
  async create(data: {
    orderId: string;
    method: string;
    status: string;
    amount: number;
    reference?: string;
    notes?: string;
  }): Promise<any> {
    return prisma.payment.create({
      data: {
        orderId: data.orderId,
        method: data.method as any,
        status: data.status as any,
        amount: data.amount,
        reference: data.reference,
        notes: data.notes,
      },
    });
  }

  /** Busca el pago de una orden (relacion 1:1). */
  async findByOrderId(orderId: string): Promise<any | null> {
    return prisma.payment.findUnique({
      where: { orderId },
      include: { order: true },
    });
  }

  /** Actualiza manualmente el estado del pago y su trazabilidad. */
  async updateStatus(
    id: string,
    data: {
      status: string;
      reference?: string;
      notes?: string;
      confirmedById?: string;
      confirmedAt?: Date;
    },
  ): Promise<any> {
    return prisma.payment.update({
      where: { id },
      data: {
        status: data.status as any,
        ...(data.reference !== undefined && { reference: data.reference }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.confirmedById !== undefined && { confirmedById: data.confirmedById }),
        ...(data.confirmedAt !== undefined && { confirmedAt: data.confirmedAt }),
      },
    });
  }
}
