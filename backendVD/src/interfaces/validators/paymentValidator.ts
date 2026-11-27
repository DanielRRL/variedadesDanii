/** Validacion del cambio manual de estado de un pago. */

import { body } from "express-validator";

export const updatePaymentStatusValidator = [
  body("status")
    .notEmpty()
    .withMessage("status is required")
    .isIn(["CONFIRMED", "FAILED", "REFUNDED"])
    .withMessage("status must be CONFIRMED, FAILED or REFUNDED"),
  body("reference")
    .optional()
    .isString()
    .isLength({ max: 200 })
    .withMessage("reference max 200 characters"),
  body("notes")
    .optional()
    .isString()
    .isLength({ max: 500 })
    .withMessage("notes max 500 characters"),
];
