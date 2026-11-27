/**
 * Rutas de gestion de ordenes de compra.
 * Todas requieren autenticacion JWT.
 * Listar todas y cambiar estado solo para ADMIN/SELLER.
 */

// Router - Crea un enrutador modular de Express.
import { Router } from "express";

// OrderController - Controlador de ordenes.
import { OrderController } from "../controllers/OrderController";

// authMiddleware - Protege rutas verificando JWT.
import { authMiddleware } from "../middleware/authMiddleware";

// roleMiddleware - Restringe acceso por rol.
import { roleMiddleware } from "../middleware/roleMiddleware";
import { optionalAuth } from "../middleware/optionalAuthMiddleware";

// Validadores de ordenes: creacion y actualizacion de estado.
import {
  createOrderValidator,
  quoteOrderValidator,
  updateOrderStatusValidator,
  validateOrderItems,
} from "../validators/orderValidator";

// validate - Middleware que revisa errores de express-validator.
import { validate } from "../validators/validate";

/**
 * Crea y retorna el router de ordenes.
 * @param orderController - Controlador inyectado desde app.ts.
 * POST / - Crear orden (autenticado, con validacion).
 * GET / - Listar todas (ADMIN/SELLER).
 * GET /my-orders - Ordenes del usuario actual.
 * GET /:id - Detalle de una orden.
 * GET /user/:userId - Ordenes de un usuario (ADMIN).
 * GET /:id/history - Historial de estados de una orden (dueno o ADMIN).
 * PATCH /:id/status - Cambiar estado (ADMIN/SELLER).
 */
export const createOrderRoutes = (
  orderController: OrderController
): Router => {
  const router = Router();

  // Cotizacion publica; si hay token verificado aplica descuento de nivel.
  router.post(
    "/quote",
    optionalAuth,
    validateOrderItems,
    quoteOrderValidator,
    validate,
    orderController.quote
  );

  // Checkout invitado: si hay token se asocia al cliente; si no, se guardan
  // los datos de contacto en el snapshot de la orden.
  router.post(
    "/",
    optionalAuth,
    validateOrderItems,
    createOrderValidator,
    validate,
    orderController.create
  );

  // Listado y gestion requieren autenticacion. Estas rutas especificas
  // deben declararse antes de "/:id" para no colisionar con el seguimiento.
  router.get(
    "/",
    authMiddleware,
    roleMiddleware("ADMIN", "SELLER"),
    orderController.getAll
  );
  router.get("/my-orders", authMiddleware, orderController.getByUser);
  router.get(
    "/user/:userId",
    authMiddleware,
    roleMiddleware("ADMIN"),
    orderController.getByUser
  );
  router.patch(
    "/:id/status",
    authMiddleware,
    roleMiddleware("ADMIN", "SELLER"),
    updateOrderStatusValidator,
    validate,
    orderController.updateStatus
  );

  // Seguimiento publico de una orden: el controlador exige que sea una orden
  // invitada o que el solicitante sea el dueno/ADMIN.
  router.get("/:id/history", optionalAuth, orderController.getOrderHistory);
  router.get("/:id", optionalAuth, orderController.getById);

  return router;
};
