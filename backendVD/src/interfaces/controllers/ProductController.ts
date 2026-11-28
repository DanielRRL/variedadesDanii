/**
 * Controlador de productos.
 * Un producto puede ser:
 * - PERFUME: esencia + frasco + ml + precio (legado).
 * - LOTION/CREAM/SHAMPOO/MAKEUP/SPLASH: productos vendibles que generan gramos.
 * - ACCESSORY: accesorios sin gramos.
 * - ESSENCE_CATALOG: esencias canjeables (precio=0, sin stock unitario).
 * GET publicos. POST/PATCH/DELETE y admin CRUD solo ADMIN con validacion.
 */

// Request, Response, NextFunction - Tipos base de Express.
import { Request, Response, NextFunction } from "express";

// IProductRepository - Repositorio de productos con metodos WithRelations.
import { IProductRepository } from "../../domain/repositories/IProductRepository";

// prisma - Para operaciones directas de ProductMovement y admin queries.
import prisma from "../../config/database";

// AppError - Para lanzar 404 si el producto no existe.
import { AppError } from "../../utils/AppError";

// param - Helper de Express 5 para extraer params.
import { param } from "../../utils/param";

// logger - Logger para operaciones de stock.
import logger from "../../utils/logger";

// bcrypt - Para verificar la contraseña del admin al eliminar.
import bcrypt from "bcrypt";

import { getEssencePrice } from "../../config/pricing";
import { SALE_STATUSES } from "../../config/orderStatuses";

function parseNotes(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : null;
  if (!raw) throw AppError.badRequest(`${field} must be an array of strings.`);
  const notes = raw.map((note) => String(note).trim()).filter(Boolean);
  if (notes.length > 12) throw AppError.badRequest(`${field} supports up to 12 notes.`);
  return notes;
}

function parseOptionalInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw AppError.badRequest(`${field} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

interface HomeCatalogItem {
  id: string;
  kind: "PRODUCT" | "ESSENCE";
  name: string;
  brand?: string | null;
  family?: string | null;
  topNotes?: string[];
  heartNotes?: string[];
  baseNotes?: string[];
  intensity?: number | null;
  durationHours?: number | null;
  priceFrom: number;
  photoUrl: string | null;
  gender: string;
  productType?: string;
  stock: number;
  freeShipping: boolean;
  createdAt: string;
  soldCount: number;
  favoriteCount: number;
}

function uniqueById(items: HomeCatalogItem[]): HomeCatalogItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function fillToLimit(
  items: HomeCatalogItem[],
  pool: HomeCatalogItem[],
  limit: number,
): HomeCatalogItem[] {
  return uniqueById([...items, ...pool]).slice(0, limit);
}

function dailyHash(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export class ProductController {
  constructor(private readonly productRepo: IProductRepository) {}

  /** GET /products - Lista productos activos con relaciones incluidas. */
  getAll = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const products = await this.productRepo.findAllWithRelations();
      res.json({ success: true, data: products });
    } catch (error) {
      next(error);
    }
  };


  /** GET /products/highlights - Colecciones publicas para la home. */
  getHighlights = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsedLimit = Number.parseInt(String(req.query.limit ?? "8"), 10);
      const limit = Math.min(12, Math.max(4, Number.isFinite(parsedLimit) ? parsedLimit : 8));

      const [products, essences, saleItems, favoriteRows] = await Promise.all([
        prisma.product.findMany({
          where: { active: true, stockUnits: { gt: 0 } },
          include: { olfactiveFamily: { select: { name: true } } },
        }),
        prisma.essence.findMany({
          where: { active: true, stockMl: { gt: 0 } },
          include: {
            olfactiveFamily: { select: { name: true } },
            house: { select: { name: true } },
          },
        }),
        prisma.orderItem.findMany({
          where: { order: { status: { in: [...SALE_STATUSES] } } },
          select: { productId: true, essenceId: true, quantity: true },
        }),
        prisma.userFavorite.findMany({
          select: { productId: true, essenceId: true },
        }),
      ]);

      const soldByProduct = new Map<string, number>();
      const soldByEssence = new Map<string, number>();
      for (const item of saleItems) {
        if (item.productId) {
          soldByProduct.set(item.productId, (soldByProduct.get(item.productId) ?? 0) + item.quantity);
        }
        if (item.essenceId) {
          soldByEssence.set(item.essenceId, (soldByEssence.get(item.essenceId) ?? 0) + item.quantity);
        }
      }

      const favoritesByProduct = new Map<string, number>();
      const favoritesByEssence = new Map<string, number>();
      for (const favorite of favoriteRows) {
        if (favorite.productId) {
          favoritesByProduct.set(favorite.productId, (favoritesByProduct.get(favorite.productId) ?? 0) + 1);
        }
        if (favorite.essenceId) {
          favoritesByEssence.set(favorite.essenceId, (favoritesByEssence.get(favorite.essenceId) ?? 0) + 1);
        }
      }

      const productItems: HomeCatalogItem[] = products.map((product) => ({
        id: product.id,
        kind: "PRODUCT",
        name: product.name,
        brand: product.brand,
        family: product.olfactiveFamily?.name ?? null,
        topNotes: product.topNotes,
        heartNotes: product.heartNotes,
        baseNotes: product.baseNotes,
        intensity: product.intensity,
        durationHours: product.durationHours,
        priceFrom: product.price,
        photoUrl: product.photoUrl,
        gender: product.gender,
        productType: product.productType,
        stock: product.stockUnits,
        freeShipping: product.freeShipping,
        createdAt: product.createdAt.toISOString(),
        soldCount: soldByProduct.get(product.id) ?? 0,
        favoriteCount: favoritesByProduct.get(product.id) ?? 0,
      }));

      const essenceItems: HomeCatalogItem[] = essences.map((essence) => ({
        id: essence.id,
        kind: "ESSENCE",
        name: essence.name,
        brand: essence.house?.name ?? essence.inspirationBrand ?? null,
        topNotes: essence.topNotes,
        heartNotes: essence.heartNotes,
        baseNotes: essence.baseNotes,
        intensity: essence.intensity,
        durationHours: essence.durationHours,
        priceFrom: getEssencePrice(1, false),
        photoUrl: essence.photoUrl,
        gender: essence.gender,
        family: essence.olfactiveFamily?.name,
        stock: essence.stockMl,
        freeShipping: essence.freeShipping,
        createdAt: essence.createdAt.toISOString(),
        soldCount: soldByEssence.get(essence.id) ?? 0,
        favoriteCount: favoritesByEssence.get(essence.id) ?? 0,
      }));

      const allItems = [...productItems, ...essenceItems];
      const newArrivals = [...allItems].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
      const dailySeed = new Date().toISOString().slice(0, 10);
      const dailyPool = [...allItems].sort(
        (a, b) =>
          dailyHash(`${dailySeed}:${a.kind}:${a.id}`) -
          dailyHash(`${dailySeed}:${b.kind}:${b.id}`),
      );

      const bestSellers = fillToLimit(
        [...allItems]
          .filter((item) => item.soldCount > 0)
          .sort((a, b) => b.soldCount - a.soldCount || b.favoriteCount - a.favoriteCount),
        newArrivals,
        limit,
      );
      const favorites = fillToLimit(
        [...allItems]
          .filter((item) => item.favoriteCount > 0)
          .sort((a, b) => b.favoriteCount - a.favoriteCount || b.soldCount - a.soldCount),
        newArrivals,
        limit,
      );
      const recommended = fillToLimit(
        [...allItems].sort(
          (a, b) =>
            b.soldCount * 3 + b.favoriteCount * 2 -
            (a.soldCount * 3 + a.favoriteCount * 2),
        ),
        dailyPool,
        limit,
      );

      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json({
        success: true,
        data: {
          bestSellers,
          favorites,
          newArrivals: newArrivals.slice(0, limit),
          dailyPick: dailyPool[0] ?? null,
          recommended,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /** GET /products/:id - Un producto con relaciones. */
  getById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const product = await this.productRepo.findByIdWithRelations(
        param(req, "id")
      );
      if (!product) {
        throw AppError.notFound("Product not found");
      }
      res.json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /products - Crea un producto nuevo (activo por defecto).
   * El body varia segun category:
   * - PERFUME: name, category, price, essenceId, bottleId, mlQuantity (requeridos).
   * - ACCESSORY / GENERAL: name, category, price (requeridos), description (opcional).
   */
  create = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { name, description, category, essenceId, bottleId, mlQuantity, price } = req.body;

      const product = await this.productRepo.create({
        name,
        description,
        category,
        essenceId: category === "PERFUME" ? essenceId : undefined,
        bottleId: category === "PERFUME" ? bottleId : undefined,
        mlQuantity: category === "PERFUME" ? mlQuantity : undefined,
        price,
        gender: "UNISEX",
        brand: null,
        olfactiveFamilyId: null,
        topNotes: [],
        heartNotes: [],
        baseNotes: [],
        intensity: null,
        durationHours: null,
        productType: "LOTION",
        generatesGram: category !== "PERFUME",
        stockUnits: 0,
        active: true,
        isPerfume: () => category === "PERFUME",
      });

      res.status(201).json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /** PATCH /products/:id - Actualiza campos de un producto. */
  update = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const product = await this.productRepo.update(param(req, "id"), req.body);
      res.json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /** DELETE /products/:id - Soft delete (desactiva el producto). */
  delete = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      await this.productRepo.delete(param(req, "id"));
      res.json({ success: true, message: "Product deactivated" });
    } catch (error) {
      next(error);
    }
  };

  // ── Admin CRUD (nuevos tipos de producto con gamificacion) ─────────────

  /** Valores validos para productType en el sistema de gamificacion. */
  private static VALID_PRODUCT_TYPES = [
    "LOTION", "CREAM", "SHAMPOO", "MAKEUP", "SPLASH", "ACCESSORY", "ESSENCE_CATALOG",
  ];

  private static generatesGram(productType: string): boolean {
    return ["LOTION", "CREAM", "SHAMPOO", "MAKEUP", "SPLASH"].includes(productType);
  }

  /**
   * POST /api/admin/products — ADMIN only
   * Crea un producto nuevo con el schema extendido (productType, stockUnits, etc.).
   * Body: { name, description?, productType, price, stockUnits, photoUrl? }
   * ESSENCE_CATALOG: price=0, stockUnits gestionado via EssenceMovement.
   * generatesGram se deriva automaticamente del productType (false para ACCESSORY y ESSENCE_CATALOG).
   */
  adminCreate = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const {
        name, description, productType, price, stockUnits, photoUrl, gender, freeShipping,
        brand, olfactiveFamilyId, topNotes, heartNotes, baseNotes, intensity, durationHours,
      } = req.body;

      // Validaciones
      if (!name || !productType) {
        throw AppError.badRequest("name and productType are required.");
      }
      if (!ProductController.VALID_PRODUCT_TYPES.includes(productType)) {
        throw AppError.badRequest(
          `productType must be one of: ${ProductController.VALID_PRODUCT_TYPES.join(", ")}`
        );
      }
      if (productType !== "ESSENCE_CATALOG" && (price === undefined || price <= 0)) {
        throw AppError.badRequest("price must be greater than 0 for sellable products.");
      }
      if (stockUnits !== undefined && stockUnits < 0) {
        throw AppError.badRequest("stockUnits cannot be negative.");
      }
      if (freeShipping !== undefined && typeof freeShipping !== "boolean") {
        throw AppError.badRequest("freeShipping must be a boolean.");
      }
      const parsedTopNotes = parseNotes(topNotes, "topNotes") ?? [];
      const parsedHeartNotes = parseNotes(heartNotes, "heartNotes") ?? [];
      const parsedBaseNotes = parseNotes(baseNotes, "baseNotes") ?? [];
      const parsedIntensity = parseOptionalInt(intensity, "intensity", 1, 5) ?? null;
      const parsedDuration = parseOptionalInt(durationHours, "durationHours", 1, 24) ?? null;

      const initialStock = Number(stockUnits ?? 0);
      const product = await prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            name,
            description: description || null,
            category: "GENERAL",
            productType: productType as any,
            price: productType === "ESSENCE_CATALOG" ? 0 : price,
            stockUnits: initialStock,
            generatesGram: ProductController.generatesGram(productType),
            photoUrl: photoUrl || null,
            gender: gender || "UNISEX",
            freeShipping: Boolean(freeShipping),
            brand: brand ? String(brand).trim() : null,
            olfactiveFamilyId: olfactiveFamilyId || null,
            topNotes: parsedTopNotes,
            heartNotes: parsedHeartNotes,
            baseNotes: parsedBaseNotes,
            intensity: parsedIntensity,
            durationHours: parsedDuration,
            active: true,
          },
        });
        if (initialStock > 0) {
          await tx.productMovement.create({
            data: {
              productId: created.id,
              type: "IN",
              quantity: initialStock,
              reason: "ADJUSTMENT",
              reference: "stock inicial",
            },
          });
        }
        return created;
      });

      res.status(201).json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/admin/products/:id — ADMIN only
   * Actualiza campos parciales de un producto.
   * Body: partial of { name, description, productType, price, stockUnits, photoUrl, active }
   * generatesGram se recalcula automaticamente si cambia productType.
   */
  adminUpdate = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = param(req, "id");
      const {
        name, description, productType, price, stockUnits, photoUrl, active, gender, freeShipping,
        brand, olfactiveFamilyId, topNotes, heartNotes, baseNotes, intensity, durationHours,
      } = req.body;

      // Validar productType si se envia
      if (productType && !ProductController.VALID_PRODUCT_TYPES.includes(productType)) {
        throw AppError.badRequest(
          `productType must be one of: ${ProductController.VALID_PRODUCT_TYPES.join(", ")}`
        );
      }
      if (price !== undefined && price <= 0) {
        throw AppError.badRequest("price must be greater than 0.");
      }
      if (stockUnits !== undefined && stockUnits < 0) {
        throw AppError.badRequest("stockUnits cannot be negative.");
      }
      if (freeShipping !== undefined && typeof freeShipping !== "boolean") {
        throw AppError.badRequest("freeShipping must be a boolean.");
      }
      const parsedTopNotes = parseNotes(topNotes, "topNotes");
      const parsedHeartNotes = parseNotes(heartNotes, "heartNotes");
      const parsedBaseNotes = parseNotes(baseNotes, "baseNotes");
      const parsedIntensity = parseOptionalInt(intensity, "intensity", 1, 5);
      const parsedDuration = parseOptionalInt(durationHours, "durationHours", 1, 24);

      const updateData: Record<string, unknown> = {};

      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (productType !== undefined) {
        updateData.productType = productType as any;
        updateData.generatesGram = ProductController.generatesGram(productType);
      }
      if (price !== undefined) updateData.price = price;
      if (photoUrl !== undefined) updateData.photoUrl = photoUrl;
      if (gender !== undefined) updateData.gender = gender;
      if (freeShipping !== undefined) updateData.freeShipping = freeShipping;
      if (brand !== undefined) updateData.brand = brand ? String(brand).trim() : null;
      if (olfactiveFamilyId !== undefined) updateData.olfactiveFamilyId = olfactiveFamilyId || null;
      if (parsedTopNotes !== undefined) updateData.topNotes = parsedTopNotes;
      if (parsedHeartNotes !== undefined) updateData.heartNotes = parsedHeartNotes;
      if (parsedBaseNotes !== undefined) updateData.baseNotes = parsedBaseNotes;
      if (parsedIntensity !== undefined) updateData.intensity = parsedIntensity;
      if (parsedDuration !== undefined) updateData.durationHours = parsedDuration;
      if (active !== undefined) updateData.active = active;

      const product = await prisma.$transaction(async (tx) => {
        if (stockUnits !== undefined) {
          const existing = await tx.product.findUnique({ where: { id } });
          if (!existing) throw AppError.notFound("Product not found");
          const delta = Number(stockUnits) - existing.stockUnits;
          if (delta !== 0) {
            await tx.productMovement.create({
              data: {
                productId: id,
                type: delta > 0 ? "IN" : "OUT",
                quantity: Math.abs(delta),
                reason: "ADJUSTMENT",
                reference: "ajuste admin",
              },
            });
          }
          updateData.stockUnits = Number(stockUnits);
        }
        return tx.product.update({ where: { id }, data: updateData });
      });

      res.json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/admin/products/:id/toggle — ADMIN only
   * Invierte el estado active del producto (true ↔ false).
   */
  adminToggleActive = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = param(req, "id");
      const existing = await prisma.product.findUnique({ where: { id } });
      if (!existing) {
        throw AppError.notFound("Product not found");
      }

      const product = await prisma.product.update({
        where: { id },
        data: { active: !existing.active },
      });

      res.json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/admin/products?page=1&limit=20&type=LOTION&active=true — ADMIN only
   * Lista todos los productos (incluyendo inactivos) con filtros opcionales.
   * Incluye stock y datos de ventas.
   */
  adminGetAll = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const page  = parseInt(String(req.query.page  ?? "1"),  10);
      const limit = parseInt(String(req.query.limit ?? "20"), 10);
      const type  = req.query.type as string | undefined;
      const genderQ = req.query.gender as string | undefined;
      const active = req.query.active as string | undefined;
      const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
      const brand = typeof req.query.brand === "string" ? req.query.brand.trim() : "";
      const family = typeof req.query.family === "string" ? req.query.family.trim() : "";
      const incomplete = req.query.incomplete === "true";

      const where: any = {};
      if (type) where.productType = type;
      if (genderQ) where.gender = genderQ;
      if (active !== undefined) where.active = active === "true";
      if (brand) where.brand = { equals: brand, mode: "insensitive" };
      if (family) where.olfactiveFamily = { name: { equals: family, mode: "insensitive" } };
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { brand: { contains: search, mode: "insensitive" } },
        ];
      }
      if (incomplete) {
        where.AND = [{
          OR: [
            { olfactiveFamilyId: null },
            { topNotes: { isEmpty: true }, heartNotes: { isEmpty: true }, baseNotes: { isEmpty: true } },
            { intensity: null },
            { durationHours: null },
          ],
        }];
      }

      const [products, total] = await Promise.all([
        prisma.product.findMany({
          where,
          include: { olfactiveFamily: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.product.count({ where }),
      ]);

      res.json({
        success: true,
        data: { products, total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/admin/products/:id/stock — ADMIN only
   * Agrega stock a un producto creando un ProductMovement IN.
   * Body: { quantity: number, notes?: string }
   */
  adminAddStock = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = param(req, "id");
      const { quantity, notes } = req.body;

      if (!quantity || typeof quantity !== "number" || quantity <= 0) {
        throw AppError.badRequest("quantity must be a positive number.");
      }

      // Verificar que el producto existe
      const existing = await prisma.product.findUnique({ where: { id } });
      if (!existing) {
        throw AppError.notFound("Product not found");
      }

      // Transaccion: crear movimiento + actualizar stock
      const [movement, product] = await prisma.$transaction([
        prisma.productMovement.create({
          data: {
            productId: id,
            type: "IN",
            quantity,
            reason: "ADJUSTMENT",
            reference: notes || null,
          },
        }),
        prisma.product.update({
          where: { id },
          data: { stockUnits: { increment: quantity } },
        }),
      ]);

      logger.info("Stock agregado a producto", {
        productId: id,
        quantity,
        newStock: product.stockUnits,
      });

      res.json({
        success: true,
        data: { product, movement },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/admin/products/:id — ADMIN only
   * Elimina un producto permanentemente.
   * Requiere password del admin en el body para confirmar.
   * Body: { password: string }
   */
  adminDelete = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = param(req, "id");
      const { password } = req.body;

      if (!password) {
        throw AppError.badRequest("Admin password is required to delete a product.");
      }

      // Verify admin password
      const adminUser = await prisma.user.findUnique({ where: { id: req.userId } });
      if (!adminUser) {
        throw AppError.unauthorized("User not found.");
      }
      if (!adminUser.password) {
        throw AppError.forbidden("Admin password not set. Login with password first.");
      }
      const valid = await bcrypt.compare(password, adminUser.password);
      if (!valid) {
        throw AppError.forbidden("Contraseña incorrecta.");
      }

      // Check product exists
      const existing = await prisma.product.findUnique({ where: { id } });
      if (!existing) {
        throw AppError.notFound("Product not found");
      }

      // Soft-delete approach: mark product inactive instead of hard-deleting
      // This preserves order history and referential integrity
      await prisma.product.update({
        where: { id },
        data: { active: false },
      });

      logger.info(`Product deleted by admin: ${existing.name} (${id})`);
      res.json({ success: true, message: "Product deleted" });
    } catch (error) {
      next(error);
    }
  };
}
