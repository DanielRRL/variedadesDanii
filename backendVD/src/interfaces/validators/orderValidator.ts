/**
 * Validacion de ordenes. Acepta el formato nuevo (`items`) y el legado
 * (`products`) para no romper clientes antiguos durante la transicion.
 */

import { body } from "express-validator";
import { Request, Response, NextFunction } from "express";

function validateItems(value: any): boolean {
  const items = value?.items ?? value?.products;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new Error("At least one item is required (max 50)");
  }
  for (const item of items) {
    if (!item?.productId && !item?.essenceId) {
      throw new Error("Each item requires productId or essenceId");
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 100) {
      throw new Error("quantity must be an integer between 1 and 100");
    }
    if (item.oz !== undefined) {
      const oz = Number(item.oz);
      if (!Number.isFinite(oz) || oz <= 0 || oz > 10) {
        throw new Error("oz must be greater than 0 and at most 10");
      }
    }
  }
  return true;
}

/** Middleware que valida items/products antes de los validadores de campos. */
export const validateOrderItems = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  try {
    validateItems(req.body);
    next();
  } catch (error) {
    res.status(400).json({
      success: false,
      errors: [{ field: "items", message: (error as Error).message }],
    });
  }
};

export const quoteOrderValidator = [
  body("deliveryType")
    .optional()
    .isIn(["PICKUP", "DELIVERY"])
    .withMessage("deliveryType must be PICKUP or DELIVERY"),
  body("deliveryAddress")
    .optional()
    .isString()
    .isLength({ max: 300 })
    .withMessage("deliveryAddress max 300 characters"),
  body("pointsToRedeem")
    .optional()
    .isInt({ min: 0 })
    .withMessage("pointsToRedeem must be a non-negative integer"),
  body("walkInClientName")
    .optional()
    .isString()
    .isLength({ min: 3, max: 100 })
    .withMessage("walkInClientName must be between 3 and 100 characters"),
  body("walkInClientEmail")
    .optional()
    .isEmail()
    .withMessage("walkInClientEmail must be a valid email"),
  body("walkInClientPhone")
    .optional()
    .isString()
    .isLength({ min: 7, max: 20 })
    .withMessage("walkInClientPhone must be between 7 and 20 characters"),
];

export const createOrderValidator = [
  body("paymentMethod")
    .notEmpty()
    .withMessage("paymentMethod is required")
    .isIn(["NEQUI", "BREB"])
    .withMessage("Invalid payment method"),
  body("type")
    .optional()
    .isIn(["ONLINE", "REFILL", "CASH_ON_DELIVERY"])
    .withMessage("Invalid order type"),
  body("deliveryType")
    .optional()
    .isIn(["PICKUP", "DELIVERY"])
    .withMessage("deliveryType must be PICKUP or DELIVERY"),
  body("deliveryAddress")
    .optional()
    .isString()
    .isLength({ max: 300 })
    .withMessage("deliveryAddress max 300 characters"),
  body("pointsToRedeem")
    .optional()
    .isInt({ min: 0 })
    .withMessage("pointsToRedeem must be a non-negative integer"),
  body("walkInClientName")
    .optional()
    .isString()
    .isLength({ min: 3, max: 100 })
    .withMessage("walkInClientName must be between 3 and 100 characters"),
  body("walkInClientEmail")
    .optional()
    .isEmail()
    .withMessage("walkInClientEmail must be a valid email"),
  body("walkInClientPhone")
    .optional()
    .isString()
    .isLength({ min: 7, max: 20 })
    .withMessage("walkInClientPhone must be between 7 and 20 characters"),
];

/** Validacion de actualizacion de estado de orden. */
export const updateOrderStatusValidator = [
  body("status")
    .notEmpty()
    .withMessage("status is required")
    .isIn(["PENDING", "PAID", "PREPARING", "READY", "SHIPPED", "DELIVERED", "CANCELLED"])
    .withMessage("Invalid order status"),
];
