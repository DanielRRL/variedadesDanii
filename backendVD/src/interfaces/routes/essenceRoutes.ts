/**
 * Rutas de gestion de esencias.
 * GET publicos (listar, ver detalle, familias, casas).
 * POST/PUT/DELETE solo para ADMIN.
 */

// Router - Crea un enrutador modular de Express.
import { Router } from "express";

// EssenceController - Controlador CRUD de esencias.
import { EssenceController } from "../controllers/EssenceController";

// authMiddleware - Protege rutas verificando JWT.
import { authMiddleware } from "../middleware/authMiddleware";

// roleMiddleware - Restringe acceso por rol.
import { roleMiddleware } from "../middleware/roleMiddleware";

// Validadores de esencias, familias y casas.
import {
  createEssenceValidator,
  createFamilyValidator,
  createHouseValidator,
  updateEssenceValidator,
} from "../validators/essenceValidator";

// validate - Middleware que revisa errores de express-validator.
import { validate } from "../validators/validate";

/**
 * Crea y retorna el router de esencias.
 * @param essenceController - Controlador inyectado desde app.ts.
 */
export const createAdminEssenceRoutes = (
  essenceController: EssenceController
): Router => {
  const router = Router();
  router.use(authMiddleware, roleMiddleware("ADMIN"));
  router.get("/", essenceController.adminGetAll);
  return router;
};

export const createEssenceRoutes = (
  essenceController: EssenceController
): Router => {
  const router = Router();

  // Rutas publicas
  router.get("/", essenceController.getAll);
  // /families y /houses MUST be registered before /:id to avoid being captured as an id param.
  router.get("/families", essenceController.getFamilies);
  router.get("/houses", essenceController.getHouses);
  router.get("/:id", essenceController.getById);

  // A partir de aqui, se requiere autenticacion
  router.use(authMiddleware);
  // Solo ADMIN puede crear, editar y eliminar esencias, familias y casas
  router.post(
    "/",
    roleMiddleware("ADMIN"),
    createEssenceValidator,
    validate,
    essenceController.create
  );
  router.post(
    "/families",
    roleMiddleware("ADMIN"),
    createFamilyValidator,
    validate,
    essenceController.createFamily
  );
  router.post(
    "/houses",
    roleMiddleware("ADMIN"),
    createHouseValidator,
    validate,
    essenceController.createHouse
  );
  router.put(
    "/:id",
    roleMiddleware("ADMIN"),
    updateEssenceValidator,
    validate,
    essenceController.update
  );
  router.delete("/:id", roleMiddleware("ADMIN"), essenceController.delete);

  return router;
};
