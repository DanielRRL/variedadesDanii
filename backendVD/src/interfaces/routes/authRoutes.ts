/**
 * Rutas de autenticacion.
 * Son publicas, no requieren JWT.
 * Usan validadores de express-validator antes del controlador.
 */

// Router - Crea un enrutador modular de Express.
import { Router } from "express";

// AuthController - Controlador con logica de registro, login y flujos de email.
import { AuthController } from "../controllers/AuthController";

// Validadores de campos para los distintos endpoints de auth.
import {
  registerValidator,
  loginValidator,
  verifyEmailValidator,
  emailValidator,
  resetPasswordValidator,
} from "../validators/authValidator";

// validate - Middleware que revisa errores de express-validator.
import { validate } from "../validators/validate";

// express-rate-limit - Protege login contra fuerza bruta.
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "Demasiados intentos de login. Intenta de nuevo en 15 minutos." },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}:${String(req.body?.email ?? "").toLowerCase()}`,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Demasiados registros. Intenta de nuevo mas tarde." },
  standardHeaders: true,
  legacyHeaders: false,
});

const emailActionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  message: { success: false, message: "Demasiadas solicitudes. Intenta de nuevo mas tarde." },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}:${String(req.body?.email ?? "").toLowerCase()}`,
});

const googleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "Demasiados intentos. Intenta de nuevo mas tarde." },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Crea y retorna el router de autenticacion.
 * @param authController - Controlador inyectado desde app.ts.
 * POST /register             - Registrar nuevo usuario.
 * POST /login                - Iniciar sesion y obtener JWT.
 * POST /verify-email         - Verificar correo con token.
 * POST /resend-verification  - Reenviar correo de verificacion.
 * POST /forgot-password      - Iniciar flujo de recuperacion de contrasena.
 * POST /reset-password       - Establecer nueva contrasena con token.
 */
export const createAuthRoutes = (authController: AuthController): Router => {
  const router = Router();

  // POST /register - Cadena: validar campos -> revisar errores -> registrar
  router.post(
    "/register",
    registerLimiter,
    registerValidator,
    validate,
    authController.register
  );

  // POST /login - Cadena: rate limiter -> validar campos -> revisar errores -> login
  router.post("/login", loginLimiter, loginValidator, validate, authController.login);

  // POST /verify-email - Verifica el correo del usuario con el token recibido
  router.post(
    "/verify-email",
    verifyEmailValidator,
    validate,
    authController.verifyEmail
  );

  // POST /resend-verification - Reenvía el correo de verificacion
  router.post(
    "/resend-verification",
    emailActionLimiter,
    emailValidator,
    validate,
    authController.resendVerification
  );

  // POST /forgot-password - Inicia el flujo de recuperacion de contrasena
  router.post(
    "/forgot-password",
    emailActionLimiter,
    emailValidator,
    validate,
    authController.forgotPassword
  );

  // POST /reset-password - Establece nueva contrasena usando el token de reset
  router.post(
    "/reset-password",
    resetPasswordValidator,
    validate,
    authController.resetPassword
  );

  // POST /google - Login/registro con Google Sign-In (no requiere validadores)
  router.post("/google", googleLimiter, authController.googleLogin);

  return router;
};

