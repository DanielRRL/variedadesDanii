/**
 * Factura propia de la venta (no electronica).
 * El PDF se genera en memoria; no se persiste ni se guarda en disco.
 */

import { Request, Response, NextFunction } from "express";
import { SaleInvoiceService } from "../../application/services/SaleInvoiceService";
import { IOrderRepository } from "../../domain/repositories/IOrderRepository";
import { AppError } from "../../utils/AppError";
import { param } from "../../utils/param";

export class SaleInvoiceController {
  constructor(
    private readonly invoiceService: SaleInvoiceService,
    private readonly orderRepo: IOrderRepository,
  ) {}

  /** GET /api/invoices/:orderId */
  getByOrder = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.assertOrderAccess(req, param(req, "orderId"));
      const invoice = await this.invoiceService.getByOrder(
        param(req, "orderId"),
      );
      res.json({ success: true, data: invoice });
    } catch (error) {
      next(error);
    }
  };

  /** GET /api/invoices/:orderId/pdf */
  downloadPdf = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const orderId = param(req, "orderId");
      await this.assertOrderAccess(req, orderId);
      const { invoice, pdf } = await this.invoiceService.getPdf(orderId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      );
      res.send(pdf);
    } catch (error) {
      next(error);
    }
  };

  /** GET /api/admin/invoices */
  list = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const requestedStatus =
        typeof req.query.status === "string" ? req.query.status : undefined;
      const orderStatuses = [
        "PENDING",
        "PAID",
        "PREPARING",
        "READY",
        "SHIPPED",
        "DELIVERED",
        "CANCELLED",
      ];
      const status =
        requestedStatus && orderStatuses.includes(requestedStatus)
          ? requestedStatus
          : undefined;
      const emailed =
        requestedStatus === "DRAFT"
          ? false
          : requestedStatus === "SENT"
            ? true
            : undefined;
      const { data, total } = await this.orderRepo.findInvoices({
        status,
        emailed,
        page,
        limit,
      });
      // Forma compatible con el panel admin actual.
      const invoices = data.map((order: any) => ({
        id: order.invoiceNumber ?? order.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
        clientName: order.walkInClient ?? order.user?.name ?? "Cliente",
        amount: order.total,
        status: order.invoiceEmailedAt ? "SENT" : "DRAFT",
        createdAt: order.invoiceIssuedAt ?? order.createdAt,
      }));
      res.json({
        success: true,
        data: {
          invoices,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /** POST /api/admin/invoices/:orderId/issue */
  issue = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.invoiceService.issueAndSend(
        param(req, "orderId"),
      );
      res.status(201).json({
        success: true,
        data: { invoice: result.invoice, emailed: result.emailed },
      });
    } catch (error) {
      next(error);
    }
  };

  /** POST /api/admin/invoices/:orderId/resend */
  resend = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invoice = await this.invoiceService.resend(
        param(req, "orderId"),
        typeof req.body?.email === "string" ? req.body.email : undefined,
      );
      res.json({ success: true, data: invoice });
    } catch (error) {
      next(error);
    }
  };

  private async assertOrderAccess(req: Request, orderId: string): Promise<void> {
    if (req.userRole === "ADMIN") {
      return;
    }
    const order = await this.orderRepo.findById(orderId);
    if (!order) {
      throw AppError.notFound("Order not found");
    }
    if (order.userId == null) {
      return;
    }
    if (order.userId !== req.userId) {
      throw AppError.forbidden("You can only view your own invoices.");
    }
  }
}
