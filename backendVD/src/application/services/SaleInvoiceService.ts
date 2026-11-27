/**
 * Genera la factura propia de Variedades Danni (no electronica).
 * El PDF se construye en memoria y no se persiste; la orden conserva
 * unicamente numero y fechas para auditoria y reenvio.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { IEmailService } from "./IEmailService";
import { IOrderRepository } from "../../domain/repositories/IOrderRepository";
import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";

export interface SaleInvoiceItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface SaleInvoiceData {
  invoiceNumber: string;
  businessName: string;
  businessNit: string;
  businessAddress: string;
  businessPhone: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  orderNumber: string;
  date: string;
  time: string;
  timezone: string;
  city: string;
  saleChannel: "ECOMMERCE" | "IN_STORE";
  items: SaleInvoiceItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  notes?: string;
}

export interface IssueInvoiceResult {
  invoice: SaleInvoiceData;
  pdf: Buffer;
  emailed: boolean;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  NEQUI: "Nequi",
  DAVIPLATA: "Daviplata",
  BANCOLOMBIA: "Bancolombia",
  BREB: "Bre-B",
  CASH: "Efectivo",
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia bancaria",
};

const INVOICEABLE_STATUSES = new Set([
  "PAID",
  "PREPARING",
  "READY",
  "SHIPPED",
  "DELIVERED",
]);

export class SaleInvoiceService {
  constructor(
    private readonly emailService: IEmailService,
    private readonly orderRepo: IOrderRepository,
  ) {}

  /**
   * Emite (si hace falta) y envia la factura de una orden.
   * No guarda el PDF: solo asigna numero y fechas en la orden.
   */
  async issueAndSend(
    orderId: string,
    options: {
      sendEmail?: boolean;
      emailTo?: string | null;
      awaitEmail?: boolean;
    } = {},
  ): Promise<IssueInvoiceResult> {
    const order = await this.orderRepo.findById(orderId);
    if (!order) {
      throw AppError.notFound("Order not found");
    }
    if (!INVOICEABLE_STATUSES.has(order.status)) {
      throw AppError.badRequest(
        `No se puede facturar una orden en estado ${order.status}`,
      );
    }

    const { invoiceNumber, issuedAt } = await this.orderRepo.claimInvoiceNumber(
      orderId,
      new Date().getFullYear(),
    );
    const invoice = this.buildInvoiceData(order, invoiceNumber, issuedAt);
    const pdf = generateSaleInvoicePdf(invoice);

    let emailed = false;
    if (options.sendEmail !== false) {
      const destination =
        options.emailTo === undefined
          ? (order.walkInClientEmail ?? order.user?.email)
          : options.emailTo;
      if (destination) {
        const sendPromise = this.sendInvoiceEmail(
          orderId,
          destination,
          invoice,
          pdf,
        );
        if (options.awaitEmail === false) {
          void sendPromise;
        } else {
          emailed = await sendPromise;
        }
      }
    }

    return { invoice, pdf, emailed };
  }

  /** Devuelve los datos de factura de una orden ya facturada. */
  async getByOrder(orderId: string): Promise<SaleInvoiceData> {
    const order = await this.orderRepo.findById(orderId);
    if (!order) {
      throw AppError.notFound("Order not found");
    }
    if (!order.invoiceNumber || !order.invoiceIssuedAt) {
      throw AppError.notFound("La orden aun no tiene factura");
    }
    return this.buildInvoiceData(
      order,
      order.invoiceNumber,
      order.invoiceIssuedAt,
    );
  }

  /** Genera el PDF de una factura existente sin almacenarlo. */
  async getPdf(orderId: string): Promise<{ invoice: SaleInvoiceData; pdf: Buffer }> {
    const invoice = await this.getByOrder(orderId);
    return { invoice, pdf: generateSaleInvoicePdf(invoice) };
  }

  /** Reenvia por correo una factura existente. */
  async resend(orderId: string, emailTo?: string | null): Promise<SaleInvoiceData> {
    const result = await this.issueAndSend(orderId, {
      sendEmail: true,
      emailTo,
    });
    return result.invoice;
  }

  private async sendInvoiceEmail(
    orderId: string,
    destination: string,
    invoice: SaleInvoiceData,
    pdf: Buffer,
  ): Promise<boolean> {
    try {
      await this.emailService.sendSaleInvoice(destination, invoice, pdf);
      await this.orderRepo.markInvoiceEmailed(orderId, new Date());
      return true;
    } catch (error) {
      logger.warn("No se pudo enviar la factura por correo", {
        orderId,
        invoiceNumber: invoice.invoiceNumber,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  private buildInvoiceData(
    order: any,
    invoiceNumber: string,
    issuedAt: Date,
  ): SaleInvoiceData {
    const { date, time } = formatBogotaDate(issuedAt);
    const clientName =
      order.walkInClient || order.user?.name || "Cliente";
    const items: SaleInvoiceItem[] = (order.items ?? []).map((item: any) => ({
      productName:
        item.itemName ||
        item.product?.name ||
        `Producto ${String(item.productId ?? item.id).slice(0, 6)}`,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    }));

    return {
      invoiceNumber,
      businessName: env.business.name,
      businessNit: env.business.nit || "Por configurar",
      businessAddress: env.business.address,
      businessPhone: env.business.phone,
      clientName,
      clientEmail: order.walkInClientEmail ?? order.user?.email ?? undefined,
      clientPhone: order.walkInClientPhone ?? order.user?.phone ?? undefined,
      orderNumber:
        order.orderNumber ?? String(order.id).slice(0, 8).toUpperCase(),
      date,
      time,
      timezone: "America/Bogota (UTC-5)",
      city: env.business.city,
      saleChannel: order.saleChannel ?? "ECOMMERCE",
      items,
      subtotal: order.subtotal,
      discount: order.discount ?? 0,
      deliveryFee: order.deliveryFee ?? 0,
      total: order.total,
      paymentMethod:
        PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod,
      notes: order.notes ?? undefined,
    };
  }
}

/** Genera el PDF de la factura propia en memoria. */
export function generateSaleInvoicePdf(invoice: SaleInvoiceData): Buffer {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(invoice.businessName, 14, 18);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`NIT: ${invoice.businessNit}`, 14, 25);
  doc.text(invoice.businessAddress, 14, 30);
  doc.text(`Tel: ${invoice.businessPhone}`, 14, 35);

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("FACTURA DE VENTA", pageWidth - 14, 18, { align: "right" });
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, pageWidth - 14, 25, { align: "right" });

  autoTable(doc, {
    startY: 44,
    head: [["Cliente", "Pedido", "Fecha", "Hora", "Canal"]],
    body: [[
      invoice.clientName,
      invoice.orderNumber,
      invoice.date,
      invoice.time,
      invoice.saleChannel === "IN_STORE" ? "Presencial" : "E-commerce",
    ]],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [33, 33, 33], textColor: 255 },
  });

  const afterClient = (doc as any).lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: afterClient,
    head: [["Producto", "Cant.", "Precio unit.", "Subtotal"]],
    body: invoice.items.map((item) => [
      item.productName,
      String(item.quantity),
      formatCop(item.unitPrice),
      formatCop(item.subtotal),
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [216, 27, 96], textColor: 255 },
    columnStyles: { 0: { cellWidth: 90 }, 3: { halign: "right" } },
  });

  const afterItems = (doc as any).lastAutoTable.finalY + 8;
  const rows: Array<[string, string]> = [
    ["Subtotal", formatCop(invoice.subtotal)],
    ["Descuento", `-${formatCop(invoice.discount)}`],
    ["Domicilio", formatCop(invoice.deliveryFee)],
    ["Total", formatCop(invoice.total)],
  ];
  autoTable(doc, {
    startY: afterItems,
    body: rows,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 1.5 },
    columnStyles: { 1: { halign: "right" } },
    margin: { left: pageWidth - 80 },
  });

  const afterTotals = (doc as any).lastAutoTable.finalY + 8;
  doc.setFontSize(9);
  doc.text(`Metodo de pago: ${invoice.paymentMethod}`, 14, afterTotals);
  if (invoice.notes) {
    doc.text(`Notas: ${invoice.notes}`, 14, afterTotals + 5);
  }
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(
    "Documento generado por Variedades DANII.",
    14,
    287,
  );

  return Buffer.from(doc.output("arraybuffer"));
}

function formatCop(value: number): string {
  return `$${Math.round(value).toLocaleString("es-CO")}`;
}

function formatBogotaDate(date: Date): { date: string; time: string } {
  const dateFmt = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  const timeFmt = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
  return { date: dateFmt, time: timeFmt };
}
