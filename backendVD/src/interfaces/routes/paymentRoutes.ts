/**
 * Rutas de pagos manuales.
 * Consulta del cliente y revision manual por parte del admin.
 */

import { Router } from "express";
import { PaymentController } from "../controllers/PaymentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { roleMiddleware } from "../middleware/roleMiddleware";
import { updatePaymentStatusValidator } from "../validators/paymentValidator";
import { validate } from "../validators/validate";

export const createPaymentRoutes = (
  paymentController: PaymentController
): Router => {
  const router = Router();

  router.use(authMiddleware);

  router.get("/order/:orderId", paymentController.getByOrder);
  router.patch(
    "/:id/status",
    roleMiddleware("ADMIN"),
    updatePaymentStatusValidator,
    validate,
    paymentController.updateStatus,
  );

  return router;
};
