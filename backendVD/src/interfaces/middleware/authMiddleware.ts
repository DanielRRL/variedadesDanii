/**
 * Middleware de autenticacion JWT.
 * Extrae el token Bearer del header Authorization,
 * lo verifica con el secret, y adjunta userId y userRole al request.
 * Si el token es invalido o no existe, lanza 401.
 */

// Request, Response, NextFunction - Tipos base de Express.
import { Request, Response, NextFunction } from "express";

// jwt - Para verificar y decodificar el token JWT.
import jwt from "jsonwebtoken";

// env - Variables de entorno con jwt.secret.
import { env } from "../../config/env";

// AppError - Para lanzar errores 401.
import { AppError } from "../../utils/AppError";

// prisma - Para verificar que el usuario existe en BD.
import prisma from "../../config/database";

/** Estructura del payload dentro del JWT. */
export interface JwtPayload {
  userId: string;
  role: string;
  ver?: number;
}

/**
 * Middleware que protege rutas verificando el JWT.
 * Agrega req.userId y req.userRole para uso en controladores.
 */
export const authMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Extraer header Authorization
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw AppError.unauthorized("Access token required");
    }

    // Extraer y verificar token
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, env.jwt.secret, {
      algorithms: ["HS256"],
    }) as JwtPayload;

    // Verificar estado actual en BD: existencia, cuenta activa, correo
    // verificado y rol vigente. No se confia en el rol del token.
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        active: true,
        emailVerified: true,
        role: true,
        tokenVersion: true,
      },
    });
    if (!user) {
      throw AppError.unauthorized(
        "Sesión inválida. Cierra sesión y vuelve a iniciar."
      );
    }
    if (!user.active) {
      throw AppError.unauthorized("Account is deactivated");
    }
    if (!user.emailVerified) {
      throw AppError.forbidden(
        "Please verify your email before accessing this resource."
      );
    }
    if ((decoded.ver ?? 0) !== user.tokenVersion) {
      throw AppError.unauthorized(
        "Sesión expirada. Vuelve a iniciar sesión."
      );
    }

    // Adjuntar datos vigentes del usuario al request
    req.userId = user.id;
    req.userRole = user.role;

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    // jwt.verify lanza error si token invalido o expirado
    next(AppError.unauthorized("Invalid or expired token"));
  }
};
