/**
 * Controlador de usuarios.
 * CRUD basico de usuarios (sin password en las respuestas).
 * Los datos se sanitizan manualmente para no exponer el hash.
 *
 * Seguridad: todo usuario autenticado puede ver/editar solo su propio perfil.
 * Solo ADMIN puede ver/editar cualquier usuario.
 */

// Request, Response, NextFunction - Tipos base de Express.
import { Request, Response, NextFunction } from "express";

// IUserRepository - Repositorio de usuarios (inyectado).
import { IUserRepository } from "../../domain/repositories/IUserRepository";
import { UserRole } from "../../domain/entities/User";

// AppError - Para lanzar 404 si el usuario no existe.
import { AppError } from "../../utils/AppError";

// param - Helper de Express 5 para extraer params de forma segura.
import { param } from "../../utils/param";

// prisma - For search queries with gram account join.
import prisma from "../../config/database";

export class UserController {
  /** Recibe IUserRepository inyectado desde app.ts. */
  constructor(private readonly userRepo: IUserRepository) {}

  /**
   * Verifica que el usuario autenticado sea el dueno del recurso o un ADMIN.
   * Lanza 403 si no cumple ninguna condicion.
   */
  private assertOwnershipOrAdmin(req: Request, targetUserId: string): void {
    const requesterId = req.userId as string;
    const requesterRole = req.userRole as string;

    if (requesterRole !== "ADMIN" && requesterId !== targetUserId) {
      throw AppError.forbidden("You can only access your own profile.");
    }
  }

  /** GET /users - Lista usuarios con búsqueda opcional por nombre/email y límite. */
  getAll = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
      const limit = req.query.limit ? Math.min(Math.max(1, Number(req.query.limit)), 100) : undefined;
      const page = req.query.page ? Math.max(1, Number(req.query.page)) : 1;
      const pageSize = limit ?? 50;

      const where: any = {};
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { phone: { contains: search } },
        ];
      }

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: {
            gramAccount: {
              select: {
                currentGrams: true,
                totalEarned: true,
                totalRedeemed: true,
                totalPurchases: true,
              },
            },
            loyaltyAccount: {
              select: { points: true, level: true, discountPct: true },
            },
          },
        }),
        prisma.user.count({ where }),
      ]);

      const sanitized = users.map((u: any) => ({
        id: u.id,
        name: u.name,
        phone: u.phone,
        email: u.email,
        role: u.role,
        active: u.active,
        emailVerified: u.emailVerified ?? false,
        createdAt: u.createdAt,
        gramAccount: u.gramAccount
          ? {
              currentGrams: u.gramAccount.currentGrams,
              totalEarned: u.gramAccount.totalEarned,
              totalRedeemed: u.gramAccount.totalRedeemed,
              totalPurchases: u.gramAccount.totalPurchases,
            }
          : undefined,
        loyaltyAccount: u.loyaltyAccount
          ? {
              points: u.loyaltyAccount.points,
              level: u.loyaltyAccount.level,
              discountPct: u.loyaltyAccount.discountPct,
            }
          : undefined,
      }));

      res.json({
        success: true,
        data: {
          users: sanitized,
          total,
          totalPages: Math.ceil(total / pageSize),
          page,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /** GET /users/:id - Obtiene un usuario por UUID. Solo el dueno o ADMIN. */
  getById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const targetId = param(req, "id");
      this.assertOwnershipOrAdmin(req, targetId);

      const user = await this.userRepo.findById(targetId);
      if (!user) {
        throw AppError.notFound("User not found");
      }
      res.json({
        success: true,
        data: {
          id: user.id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          role: user.role,
          active: user.active,
          emailVerified: user.emailVerified ?? false,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /** PATCH /users/:id/verify - Admin manually verifies a user's email. */
  adminVerify = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = param(req, "id");
      const user = await this.userRepo.findById(userId);
      if (!user) {
        throw AppError.notFound("User not found");
      }
      if (user.emailVerified) {
        res.json({ success: true, message: "User is already verified" });
        return;
      }
      await this.userRepo.update(userId, { emailVerified: true });
      res.json({ success: true, message: "User verified successfully" });
    } catch (error) {
      next(error);
    }
  };

  /** PUT /users/:id - Actualiza solo campos permitidos. */
  update = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const targetId = param(req, "id");
      this.assertOwnershipOrAdmin(req, targetId);

      const requesterRole = req.userRole as string;
      const data: {
        name?: string;
        phone?: string;
        role?: UserRole;
        active?: boolean;
        emailVerified?: boolean;
      } = {};

      if (typeof req.body.name === "string") data.name = req.body.name.trim();
      if (typeof req.body.phone === "string") data.phone = req.body.phone.trim();

      if (requesterRole === "ADMIN") {
        const roles = ["ADMIN", "CLIENT", "SELLER", "DELIVERY"];
        if (typeof req.body.role === "string") {
          if (!roles.includes(req.body.role)) {
            throw AppError.badRequest("Invalid role");
          }
          data.role = req.body.role as UserRole;
        }
        if (typeof req.body.active === "boolean") data.active = req.body.active;
        if (typeof req.body.emailVerified === "boolean") {
          data.emailVerified = req.body.emailVerified;
        }
      }

      if (data.name !== undefined && data.name.length < 2) {
        throw AppError.badRequest("Name must be at least 2 characters");
      }
      if (data.phone !== undefined && !/^\+?\d{7,15}$/.test(data.phone)) {
        throw AppError.badRequest("Invalid phone number format");
      }

      const shouldRevoke =
        requesterRole === "ADMIN" &&
        (data.role !== undefined || data.active !== undefined);

      const user =
        Object.keys(data).length > 0
          ? await this.userRepo.update(targetId, data)
          : await this.userRepo.findById(targetId);
      if (!user) {
        throw AppError.notFound("User not found");
      }
      if (shouldRevoke) {
        await this.userRepo.revokeSessions(targetId);
      }

      res.json({
        success: true,
        data: {
          id: user.id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          role: user.role,
          active: user.active,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}
