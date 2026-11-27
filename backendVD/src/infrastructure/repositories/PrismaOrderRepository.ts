/**
 * Implementacion del repositorio de ordenes con Prisma.
 * Las consultas incluyen relaciones anidadas (usuario, items -> producto,
 * pago, descuentos) para que la API pueda devolver ordenes completas.
 */

// prisma - Instancia singleton del cliente de base de datos.
import prisma from "../../config/database";

// IOrderRepository - Contrato CRUD + busqueda por usuario.
// CreateOrderData - DTO con la estructura necesaria para crear una orden.
import {
  IOrderRepository,
  CreateOrderData,
  OrderFilter,
} from "../../domain/repositories/IOrderRepository";
import { AppError } from "../../utils/AppError";

export class PrismaOrderRepository implements IOrderRepository {
  /**
   * Obtiene todas las ordenes con relaciones (usuario, items, pago, descuentos).
   * El usuario se proyecta con select para no exponer el hash de la contrasena.
   */
  async findAll(): Promise<any[]> {
    return prisma.order.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        items: { include: { product: true } },
        payment: true,
        discounts: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Obtiene pedidos paginados con filtros opcionales de canal, estado y rango de fechas.
   */
  async findAllFiltered(filters: OrderFilter): Promise<{ data: any[]; total: number }> {
    const where: any = {};

    if (filters.channel) {
      where.saleChannel = filters.channel;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.search) {
      const search = filters.search.trim();
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { walkInClient: { contains: search, mode: "insensitive" } },
        { walkInClientEmail: { contains: search, mode: "insensitive" } },
        { walkInClientPhone: { contains: search } },
        { user: { name: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
        { user: { phone: { contains: search } } },
      ];
    }
    if (filters.from || filters.to) {
      where.createdAt = {};
      if (filters.from) where.createdAt.gte = new Date(filters.from);
      if (filters.to) where.createdAt.lte = new Date(filters.to);
    }

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, phone: true, email: true } },
          items: { include: { product: true } },
          payment: true,
          discounts: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return { data, total };
  }

  /**
   * Busca una orden por UUID incluyendo direccion de envio
   * ademas de las relaciones estandar.
   */
  async findById(id: string): Promise<any | null> {
    return prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        items: { include: { product: true } },
        payment: true,
        discounts: true,
      },
    });
  }

  /** Obtiene todas las ordenes de un usuario especifico. */
  async findByUserId(userId: string): Promise<any[]> {
    return prisma.order.findMany({
      where: { userId },
      include: {
        items: { include: { product: true } },
        payment: true,
        discounts: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Crea una orden con numero legible unico en formato VD-YYYYXXXX.
   *
   * Estrategia de numeracion atomica con secuencia PostgreSQL:
   * Se usa nextval('order_number_seq') en lugar de MAX(orderNumber)+1
   * para evitar la condicion de carrera en la que dos solicitudes
   * concurrentes leen el mismo MAX y generan el mismo numero siguiente.
   * nextval() garantiza unicidad incluso bajo alta concurrencia sin
   * necesidad de transacciones explicitas ni bloqueos a nivel de aplicacion.
   * Los gaps en la secuencia (por rollbacks) son aceptables.
   *
   * Formato: VD-{AÑO}{SEQ con padding de 4 digitos}
   * Ejemplo:  VD-20260001 = primera orden del año 2026.
   */
  async create(data: CreateOrderData): Promise<any> {
    // El OrderCounter reemplaza la secuencia PostgreSQL para compatibilidad con Prisma 7.
    const counter = await prisma.orderCounter.create({});
    const seq = counter.id;
    const year = new Date().getFullYear();
    const orderNumber = `VD-${year}${String(seq).padStart(4, "0")}`;

    return prisma.order.create({
      data: {
        orderNumber,
        userId: data.userId ?? null,
        walkInClient: data.walkInClient,
        walkInClientEmail: data.walkInClientEmail,
        walkInClientPhone: data.walkInClientPhone,
        createdById: data.createdById,
        type: data.type as any,
        paymentMethod: data.paymentMethod as any,
        notes: data.notes,
        subtotal: data.subtotal,
        discount: data.discount,
        total: data.total,
        deliveryType: (data.deliveryType ?? "PICKUP") as any,
        deliveryAddress: data.deliveryAddress,
        deliveryFee: data.deliveryFee ?? 0,
        // Creacion anidada de items de la orden
        items: {
          create: data.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal,
          })),
        },
        // Descuentos opcionales (devolucion frasco, frecuente, volumen)
        discounts: data.discounts
          ? {
              create: data.discounts.map((d) => ({
                type: d.type as any,
                percentage: d.percentage,
                amount: d.amount,
                description: d.description,
              })),
            }
          : undefined,
      },
      include: {
        items: { include: { product: true } },
        payment: true,
        discounts: true,
      },
    });
  }

  /** Actualiza el estado de una orden (PENDING -> CONFIRMED -> SHIPPED, etc.). */
  async updateStatus(id: string, status: string): Promise<any> {
    return prisma.order.update({
      where: { id },
      data: { status: status as any },
      include: {
        items: true,
        payment: true,
      },
    });
  }

  /** Actualiza campos arbitrarios de un pedido. */
  async update(id: string, data: Record<string, unknown>): Promise<any> {
    return prisma.order.update({
      where: { id },
      data: data as any,
    });
  }

  /**
   * Reserva el siguiente numero FAC-YYYY-NNNN de forma atomica.
   * El updateMany condicional evita que dos requests se queden con numeros
   * distintos para la misma orden; el perdedor reutiliza el numero ganador.
   */
  async claimInvoiceNumber(
    orderId: string,
    year: number
  ): Promise<{ invoiceNumber: string; issuedAt: Date }> {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: { invoiceNumber: true, invoiceIssuedAt: true },
      });
      if (!order) {
        throw AppError.notFound("Order not found");
      }
      if (order.invoiceNumber && order.invoiceIssuedAt) {
        return {
          invoiceNumber: order.invoiceNumber,
          issuedAt: order.invoiceIssuedAt,
        };
      }

      const counter = await tx.invoiceCounter.upsert({
        where: { year },
        create: { year, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } },
      });
      const invoiceNumber = `FAC-${year}-${String(counter.lastNumber).padStart(4, "0")}`;
      const issuedAt = new Date();

      const claimed = await tx.order.updateMany({
        where: { id: orderId, invoiceNumber: null },
        data: { invoiceNumber, invoiceIssuedAt: issuedAt },
      });
      if (claimed.count === 1) {
        return { invoiceNumber, issuedAt };
      }

      const current = await tx.order.findUnique({
        where: { id: orderId },
        select: { invoiceNumber: true, invoiceIssuedAt: true },
      });
      if (!current?.invoiceNumber || !current.invoiceIssuedAt) {
        throw AppError.internal("No se pudo asignar el numero de factura");
      }
      return {
        invoiceNumber: current.invoiceNumber,
        issuedAt: current.invoiceIssuedAt,
      };
    });
  }

  /** Registra la fecha del ultimo envio exitoso de la factura. */
  async markInvoiceEmailed(orderId: string, emailedAt: Date): Promise<void> {
    await prisma.order.update({
      where: { id: orderId },
      data: { invoiceEmailedAt: emailedAt },
    });
  }

  /** Lista ordenes con factura emitida para el panel administrativo. */
  async findInvoices(filters: {
    status?: string;
    emailed?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ data: any[]; total: number }> {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const where: any = { invoiceNumber: { not: null } };
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.emailed === true) {
      where.invoiceEmailedAt = { not: null };
    } else if (filters.emailed === false) {
      where.invoiceEmailedAt = null;
    }

    const [data, total] = await Promise.all([
      prisma.order.findMany({
        where,
        select: {
          id: true,
          orderNumber: true,
          invoiceNumber: true,
          invoiceIssuedAt: true,
          invoiceEmailedAt: true,
          status: true,
          total: true,
          saleChannel: true,
          walkInClient: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { invoiceIssuedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return { data, total };
  }
}
