/**
 * Interface del repositorio de Pagos.
 * Define operaciones para registrar y consultar pagos asociados a pedidos.
 * Cada pedido tiene un unico pago (relacion 1:1 via orderId unique).
 */

/** Contrato del repositorio de pagos. */
export interface IPaymentRepository {
  /** Crea un registro de pago asociado a un pedido. */
  create(data: {
    orderId: string;
    method: string;
    status: string;
    amount: number;
    reference?: string;
    notes?: string;
  }): Promise<any>;

  /** Busca el pago asociado a un pedido. */
  findByOrderId(orderId: string): Promise<any | null>;

  /** Actualiza manualmente el estado de un pago. */
  updateStatus(
    id: string,
    data: {
      status: string;
      reference?: string;
      notes?: string;
      confirmedById?: string;
      confirmedAt?: Date;
    },
  ): Promise<any>;
}
