/**
 * Subida de imagenes para productos/esencias (solo ADMIN).
 * Se valida el contenido real por magic bytes, no solo el MIME declarado.
 */

import { Router } from "express";
import multer from "multer";
import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import { authMiddleware } from "../middleware/authMiddleware";
import { roleMiddleware } from "../middleware/roleMiddleware";

const UPLOAD_DIR = path.resolve(__dirname, "../../../uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DECLARED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (DECLARED_MIMES.has(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error("Tipo de archivo no permitido."));
  },
});

/** Detecta el tipo real de imagen por sus primeros bytes. */
function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: "image/png", ext: ".png" };
  }
  const ascii = buffer.subarray(0, 12).toString("ascii");
  if (ascii.startsWith("GIF87a") || ascii.startsWith("GIF89a")) {
    return { mime: "image/gif", ext: ".gif" };
  }
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP") {
    return { mime: "image/webp", ext: ".webp" };
  }
  if (ascii.slice(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii.slice(8, 12))) {
    return { mime: "image/avif", ext: ".avif" };
  }
  return null;
}

export function createUploadRoutes(): Router {
  const router = Router();

  router.post(
    "/",
    authMiddleware,
    roleMiddleware("ADMIN"),
    (req, res, next) => {
      upload.single("image")(req, res, async (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
            res.status(413).json({
              success: false,
              message: "El archivo excede el tamaño máximo de 5 MB",
            });
            return;
          }
          res.status(400).json({
            success: false,
            message: err.message || "Error al subir el archivo",
          });
          return;
        }

        if (!req.file) {
          res.status(400).json({
            success: false,
            message: "No se recibió ningún archivo. Usar campo 'image'",
          });
          return;
        }

        const detected = detectImageType(req.file.buffer);
        if (!detected) {
          res.status(400).json({
            success: false,
            message: "El archivo no es una imagen válida",
          });
          return;
        }

        try {
          const filename = `${Date.now()}-${randomBytes(6).toString("hex")}${detected.ext}`;
          await fs.promises.writeFile(
            path.join(UPLOAD_DIR, filename),
            req.file.buffer,
          );
          res.status(201).json({
            success: true,
            data: {
              url: `/uploads/${filename}`,
              filename,
              size: req.file.size,
            },
          });
        } catch (writeError) {
          next(writeError);
        }
      });
    },
  );

  return router;
}
