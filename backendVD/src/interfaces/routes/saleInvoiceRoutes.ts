import { Router } from "express";
import { SaleInvoiceController } from "../controllers/SaleInvoiceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { roleMiddleware } from "../middleware/roleMiddleware";

/** Factura propia visible para el cliente dueno y ADMIN. */
export function createSaleInvoiceRoutes(
  controller: SaleInvoiceController,
): Router {
  const router = Router();
  router.use(authMiddleware);
  router.get("/:orderId", controller.getByOrder);
  router.get("/:orderId/pdf", controller.downloadPdf);
  return router;
}

/** Gestion de facturas propias desde el panel admin. */
export function createAdminSaleInvoiceRoutes(
  controller: SaleInvoiceController,
): Router {
  const router = Router();
  router.use(authMiddleware, roleMiddleware("ADMIN"));
  router.get("/", controller.list);
  router.post("/:orderId/issue", controller.issue);
  router.post("/:orderId/resend", controller.resend);
  // Alias temporal para el panel admin anterior.
  router.post("/:orderId/retry", controller.issue);
  return router;
}
