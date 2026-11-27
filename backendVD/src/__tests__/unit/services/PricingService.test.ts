import { describe, it, expect, vi } from "vitest";
import { PricingService } from "../../../application/services/PricingService";
import type { IProductRepository } from "../../../domain/repositories/IProductRepository";
import type { IEssenceRepository } from "../../../domain/repositories/IEssenceRepository";

const essence = {
  id: "essence-1",
  name: "Esencia Test",
  active: true,
  olfactiveFamilyId: "fam-1",
};

const product = {
  id: "product-1",
  name: "Lotion Test",
  category: "GENERAL",
  price: 25000,
  active: true,
  essenceId: null,
  bottleId: null,
  mlQuantity: null,
};

function makeProductRepo(): IProductRepository {
  return {
    findAll: vi.fn(),
    findAllWithRelations: vi.fn(),
    findById: vi.fn(),
    findByIdWithRelations: vi.fn(async (id: string) =>
      id === product.id ? product : null,
    ),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

function makeEssenceRepo(): IEssenceRepository {
  return {
    findAll: vi.fn(),
    findAllFamilies: vi.fn(),
    findById: vi.fn(async (id: string) =>
      id === essence.id ? (essence as any) : null,
    ),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe("PricingService", () => {
  const service = new PricingService(makeProductRepo(), makeEssenceRepo());

  it("calcula esencia por onzas con precio global", async () => {
    const items = await service.prepareItems([
      { essenceId: essence.id, oz: 2, quantity: 1 },
    ]);
    const quote = service.calculateTotals(items);

    expect(items[0]).toMatchObject({
      itemType: "ESSENCE",
      unitPrice: 29000,
      mlQuantity: 22,
      subtotal: 29000,
    });
    expect(quote.total).toBe(29000);
  });

  it("resuelve el formato legado que envia el id de esencia como productId", async () => {
    const items = await service.prepareItems([
      { productId: essence.id, quantity: 1 },
    ]);
    expect(items[0].itemType).toBe("ESSENCE");
    expect(items[0].unitPrice).toBe(16000);
  });

  it("cobra domicilio solo cuando deliveryType es DELIVERY", async () => {
    const items = await service.prepareItems([
      { productId: product.id, quantity: 1 },
    ]);
    const pickup = service.calculateTotals(items, { deliveryType: "PICKUP" });
    const delivery = service.calculateTotals(items, { deliveryType: "DELIVERY" });

    expect(pickup.total).toBe(25000);
    expect(delivery.deliveryFee).toBe(5000);
    expect(delivery.total).toBe(30000);
  });

  it("aplica descuento de nivel solo a productos, no a esencias", async () => {
    const items = await service.prepareItems([
      { productId: product.id, quantity: 2 },
      { essenceId: essence.id, oz: 1, quantity: 1 },
    ]);
    const quote = service.calculateTotals(items, { loyaltyDiscountPct: 10 });

    expect(quote.subtotal).toBe(66000);
    expect(quote.discount).toBe(5000);
    expect(quote.total).toBe(61000);
  });

  it("rechaza refill en e-commerce", async () => {
    await expect(
      service.prepareItems(
        [{ essenceId: essence.id, oz: 1, quantity: 1, isRefill: true }],
        { allowRefill: false },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rechaza cantidades fuera de rango", async () => {
    await expect(
      service.prepareItems([{ productId: product.id, quantity: 0 }]),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      service.prepareItems([{ productId: product.id, quantity: 101 }]),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
