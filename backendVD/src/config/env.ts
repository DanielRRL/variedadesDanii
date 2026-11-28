/**
 * Configuracion de variables de entorno con validacion Zod.
 * Carga las variables desde el archivo .env usando dotenv y las valida
 * con un schema Zod al arrancar. Si faltan variables criticas el proceso
 * termina con un mensaje claro indicando que falta.
 */

import dotenv from "dotenv";
import { z } from "zod";

// Cargar .env antes de validar
dotenv.config();

// Helpers para transformar strings de env a numeros con defaults
const numericString = (fallback: number) =>
  z.string().optional().transform((v) => parseInt(v || String(fallback), 10));

// Schema de validacion: las vars criticas (DATABASE_URL, JWT_SECRET) son requeridas.
// Las opcionales tienen defaults seguros para desarrollo local.
const envSchema = z.object({
  PORT: numericString(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatoria"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters for security"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  RATE_LIMIT_WINDOW_MS: numericString(900000),
  RATE_LIMIT_MAX: numericString(1000),
  LOG_TO_FILES: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),

  // Datos del negocio para la factura propia
  BUSINESS_NIT: z.string().default(""),
  BUSINESS_NAME: z.string().default("Variedades DANII"),
  BUSINESS_ADDRESS: z.string().default("Armenia, Quindío, Colombia"),
  BUSINESS_PHONE: z.string().default("300 383 7442"),
  BUSINESS_CITY: z.string().default("Armenia, Quindío"),

  // Email (SMTP) — opcionales, el servicio maneja la ausencia gracefully
  EMAIL_HOST: z.string().default("smtp-relay.brevo.com"),

  // Google OAuth — opcional, habilita login con Google si se configura
  GOOGLE_CLIENT_ID: z.string().default(""),
  EMAIL_PORT: numericString(587),
  EMAIL_USER: z.string().default(""),
  EMAIL_PASS: z.string().default(""),
  EMAIL_FROM: z.string().default("no-reply@variedadesdanii.com"),
  EMAIL_FROM_NAME: z.string().default("Variedades DANII Perfumeria"),

  // Admin seed
  ADMIN_EMAIL: z.string().default("admin@variedadesdanii.com"),
  ADMIN_PASSWORD: z.string().min(8),
  ADMIN_NAME: z.string().default("Administrador"),
  ADMIN_PHONE: z.string().default("+573000000000"),
});

// Validar y parsear al arrancar. Si falla, loguear errores y detener el proceso.
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Variables de entorno invalidas:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

const v = parsed.data;

/**
 * Objeto inmutable con todas las variables de entorno validadas.
 * Cada modulo importa este objeto en vez de leer process.env directamente.
 */
export const env = {
  port: v.PORT,
  nodeEnv: v.NODE_ENV,
  databaseUrl: v.DATABASE_URL,
  frontendUrl: v.FRONTEND_URL,

  jwt: {
    secret: v.JWT_SECRET,
    expiresIn: v.JWT_EXPIRES_IN,
  },

  cors: {
    origin: v.CORS_ORIGIN,
  },

  rateLimit: {
    windowMs: v.RATE_LIMIT_WINDOW_MS,
    max: v.RATE_LIMIT_MAX,
  },

  logToFiles: v.LOG_TO_FILES,

  email: {
    host: v.EMAIL_HOST,
    port: v.EMAIL_PORT,
    user: v.EMAIL_USER,
    pass: v.EMAIL_PASS,
    from: v.EMAIL_FROM,
    fromName: v.EMAIL_FROM_NAME,
  },

  business: {
    nit: v.BUSINESS_NIT,
    name: v.BUSINESS_NAME,
    address: v.BUSINESS_ADDRESS,
    phone: v.BUSINESS_PHONE,
    city: v.BUSINESS_CITY,
  },

  admin: {
    email: v.ADMIN_EMAIL,
    password: v.ADMIN_PASSWORD,
    name: v.ADMIN_NAME,
    phone: v.ADMIN_PHONE,
  },

  google: {
    clientId: v.GOOGLE_CLIENT_ID,
  },
} as const;
