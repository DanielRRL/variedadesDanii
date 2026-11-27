/**
 * Middleware global de manejo de errores.
 * Express requiere 4 parametros (err, req, res, next) para reconocerlo.
 * Si el error es AppError, responde con su statusCode y mensaje.
 * Si es un error inesperado, responde 500 y lo registra en el log.
 * Incluye requestId para trazabilidad entre logs y respuestas al cliente.
 */

// Request, Response, NextFunction - Tipos base de Express.
import { Request, Response, NextFunction } from "express";

// AppError - Para distinguir errores controlados de inesperados.
import { AppError } from "../../utils/AppError";

// logger - Para registrar errores no controlados.
import logger from "../../utils/logger";

/**
 * Error handler central de la aplicacion.
 * Se registra al final de la cadena de middlewares en app.ts.
 */
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const requestId = req.requestId || "unknown";

  // Error controlado (AppError): responder con status y mensaje especificos
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      requestId,
    });
    return;
  }

  // JSON malformado enviado por el cliente.
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      message: "Invalid JSON body",
      requestId,
    });
    return;
  }

  // Errores conocidos de Prisma.
  const prismaCode = (err as { code?: string }).code;
  if (prismaCode) {
    const statusByCode: Record<string, number> = {
      P2002: 409,
      P2003: 409,
      P2025: 404,
    };
    const status = statusByCode[prismaCode];
    if (status) {
      const message =
        prismaCode === "P2002"
          ? "A record with the same unique value already exists"
          : prismaCode === "P2025"
            ? "Resource not found"
            : "The operation conflicts with related data";
      res.status(status).json({ success: false, message, requestId });
      return;
    }
  }

  // Error inesperado: loguear y responder 500
  logger.error("Unhandled error:", { requestId, error: err });

  res.status(500).json({
    success: false,
    message: "Internal server error",
    requestId,
  });
};
