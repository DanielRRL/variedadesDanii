/**
 * Integracion real contra PostgreSQL de test.
 * Requiere TEST_DATABASE_URL y una base migrada; si no existe, se omite.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

const TEST_DB = process.env.TEST_DATABASE_URL;
if (TEST_DB) {
  process.env.DATABASE_URL = TEST_DB;
}

const emailMock = {
  sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendOrderConfirmation: vi.fn().mockResolvedValue(undefined),
  sendOrderStatusUpdate: vi.fn().mockResolvedValue(undefined),
  sendLoyaltyLevelUp: vi.fn().mockResolvedValue(undefined),
  sendReferralReward: vi.fn().mockResolvedValue(undefined),
  sendSaleInvoice: vi.fn().mockResolvedValue(undefined),
};

vi.mock("../../infrastructure/notifications/EmailService", () => ({
  EmailService: class MockEmailService {
    sendVerificationEmail = emailMock.sendVerificationEmail;
    sendPasswordResetEmail = emailMock.sendPasswordResetEmail;
    sendOrderConfirmation = emailMock.sendOrderConfirmation;
    sendOrderStatusUpdate = emailMock.sendOrderStatusUpdate;
    sendLoyaltyLevelUp = emailMock.sendLoyaltyLevelUp;
    sendReferralReward = emailMock.sendReferralReward;
    sendSaleInvoice = emailMock.sendSaleInvoice;
  },
}));

describe.skipIf(!TEST_DB)("Sales API integration", () => {
  let app: any;
  let prisma: any;
  let adminToken = "";
  let clientToken = "";
  let essenceId = "";
  let productId = "";
  let orderId = "";
  let paymentId = "";
  let clientUserId = "";
  let posOrderId = "";
  let referredUserId = "";
  let createdProductId = "";

  beforeAll(async () => {
    const [{ createApp }, database] = await Promise.all([
      import("../../app"),
      import("../../config/database"),
    ]);
    prisma = database.default;

    const tables: Array<{ tablename: string }> = await prisma.$queryRawUnsafe(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (tables.length > 0) {
      await prisma.$executeRawUnsafe(
        `TRUNCATE TABLE ${tables.map((t: { tablename: string }) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
    }

    const family = await prisma.olfactiveFamily.create({
      data: { name: "Test Family" },
    });
    const admin = await prisma.user.create({
      data: {
        name: "Admin Test",
        email: "admin@test.com",
        phone: "+573000000001",
        password: await bcrypt.hash("Admin123#", 10),
        role: "ADMIN",
        active: true,
        emailVerified: true,
      },
    });
    const essence = await prisma.essence.create({
      data: {
        name: "Essence Test",
        olfactiveFamilyId: family.id,
        stockMl: 1000,
        active: true,
      },
    });
    essenceId = essence.id;
    const product = await prisma.product.create({
      data: {
        name: "Lotion Test",
        category: "GENERAL",
        productType: "LOTION",
        price: 25000,
        stockUnits: 10,
        generatesGram: true,
        active: true,
      },
    });
    productId = product.id;

    app = createApp();

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: admin.email, password: "Admin123#" });
    adminToken = adminLogin.body.data.token;

    const register = await request(app).post("/api/auth/register").send({
      name: "Client Test",
      email: "client@test.com",
      phone: "+573000000002",
      password: "Client123#",
    });
    clientUserId = register.body.data.user.id;
    await prisma.user.update({
      where: { id: clientUserId },
      data: { emailVerified: true },
    });
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "client@test.com", password: "Client123#" });
    clientToken = login.body.data.token;
  });

  it("cotiza, crea orden, descuenta stock y genera factura al confirmar pago", async () => {
    const quote = await request(app)
      .post("/api/orders/quote")
      .set("Authorization", `Bearer ${clientToken}`)
      .send({
        items: [{ essenceId, oz: 2, quantity: 1 }],
        deliveryType: "DELIVERY",
        deliveryAddress: "Calle 1 # 2-3, Armenia",
      });

    expect(quote.status).toBe(200);
    expect(quote.body.data.total).toBe(34000);
    expect(quote.body.data.deliveryFee).toBe(5000);

    const create = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${clientToken}`)
      .send({
        items: [{ essenceId, oz: 2, quantity: 1 }],
        deliveryType: "DELIVERY",
        deliveryAddress: "Calle 1 # 2-3, Armenia",
        paymentMethod: "NEQUI",
      });

    expect(create.status).toBe(201);
    orderId = create.body.data.order.id;
    paymentId = create.body.data.order.payment.id;
    expect(create.body.data.order.total).toBe(34000);

    const essenceAfter = await prisma.essence.findUnique({
      where: { id: essenceId },
    });
    expect(essenceAfter.stockMl).toBe(978);

    const confirm = await request(app)
      .patch(`/api/payments/${paymentId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "CONFIRMED", reference: "NEQUI-TEST" });
    expect(confirm.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 150));

    const invoice = await request(app)
      .get(`/api/invoices/${orderId}`)
      .set("Authorization", `Bearer ${clientToken}`);
    expect(invoice.status).toBe(200);
    expect(invoice.body.data.invoiceNumber).toMatch(/^FAC-\d{4}-\d{4}$/);

    const pdf = await request(app)
      .get(`/api/invoices/${orderId}/pdf`)
      .set("Authorization", `Bearer ${clientToken}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
  });

  it("acredita puntos y gramos al entregar y respeta el tope de gramos", async () => {
    await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "READY" });
    const delivered = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "DELIVERED" });
    expect(delivered.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 200));

    const loyalty = await request(app)
      .get("/api/loyalty/account")
      .set("Authorization", `Bearer ${clientToken}`);
    expect(loyalty.body.data.account.points).toBe(34500);

    const grams = await request(app)
      .get("/api/grams/account")
      .set("Authorization", `Bearer ${clientToken}`);
    expect(grams.body.data.account.totalPurchases).toBe(1);
  });

  it("registra una venta POS con pago confirmado y factura", async () => {
    const pos = await request(app)
      .post("/api/pos/sales")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        products: [{ productId, quantity: 2 }],
        paymentMethod: "CASH",
        walkInClientName: "Cliente POS",
        walkInClientEmail: "pos@test.com",
      });

    expect(pos.status).toBe(201);
    posOrderId = pos.body.data.order.id;
    expect(pos.body.data.invoice.invoiceNumber).toMatch(/^FAC-/);
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    expect(product.stockUnits).toBe(8);
  });

  it("cancela una orden y devuelve el stock", async () => {
    const create = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${clientToken}`)
      .send({
        items: [{ productId, quantity: 2 }],
        paymentMethod: "NEQUI",
      });
    expect(create.status).toBe(201);
    const cancelOrderId = create.body.data.order.id;

    const cancel = await request(app)
      .patch(`/api/orders/${cancelOrderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "CANCELLED" });
    expect(cancel.status).toBe(200);

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    expect(product.stockUnits).toBe(8);
  });

  it("no permite que un cliente vea la factura de otro", async () => {
    const other = await prisma.user.create({
      data: {
        name: "Other",
        email: "other@test.com",
        phone: "+573000000003",
        password: await bcrypt.hash("Other123#", 10),
        role: "CLIENT",
        active: true,
        emailVerified: true,
      },
    });
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: other.email, password: "Other123#" });
    const forbidden = await request(app)
      .get(`/api/invoices/${orderId}`)
      .set("Authorization", `Bearer ${login.body.data.token}`);
    expect(forbidden.status).toBe(403);
  });
  it("cubre catalogo, inventario, usuarios, pagos, reportes y POS", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const clientAuth = { Authorization: `Bearer ${clientToken}` };

    expect((await request(app).get("/api/essences")).status).toBe(200);
    expect((await request(app).get(`/api/essences/${essenceId}`)).status).toBe(200);
    expect((await request(app).get("/api/essences/families")).status).toBe(200);
    expect((await request(app).get("/api/essences/houses")).status).toBe(200);

    const bottle = await request(app)
      .post("/api/bottles")
      .set(auth)
      .send({ name: "Bottle Test", type: "STANDARD", material: "Vidrio", capacityMl: 30 });
    expect(bottle.status).toBe(201);
    expect((await request(app).get(`/api/bottles/${bottle.body.data.id}`)).status).toBe(200);
    expect(
      (await request(app).put(`/api/bottles/${bottle.body.data.id}`).set(auth).send({ capacityMl: 50 })).status,
    ).toBe(200);
    expect((await request(app).delete(`/api/bottles/${bottle.body.data.id}`).set(auth)).status).toBe(200);

    const createdProduct = await request(app)
      .post("/api/admin/products")
      .set(auth)
      .send({ name: "Cream Test", productType: "CREAM", price: 20000, stockUnits: 5 });
    expect(createdProduct.status).toBe(201);
    const tempProductId = createdProduct.body.data.id;
    createdProductId = tempProductId;
    expect(
      (await request(app).post(`/api/admin/products/${tempProductId}/stock`).set(auth).send({ quantity: 3 })).status,
    ).toBe(200);
    expect(
      (await request(app).put(`/api/admin/products/${tempProductId}`).set(auth).send({ price: 21000 })).status,
    ).toBe(200);
    expect(
      (await request(app).patch(`/api/admin/products/${tempProductId}/toggle`).set(auth)).status,
    ).toBe(200);
    expect((await request(app).get("/api/admin/products").set(auth)).status).toBe(200);

    const tempEssence = await prisma.essence.create({
      data: { name: "Audit Essence", olfactiveFamilyId: (await prisma.olfactiveFamily.findFirst())!.id, stockMl: 0 },
    });
    expect(
      (await request(app).post("/api/inventory/essence/movement").set(auth).send({
        essenceId: tempEssence.id, type: "IN", ml: 100, reason: "PURCHASE",
      })).status,
    ).toBe(201);
    expect(
      (await request(app).post("/api/inventory/essence/movement").set(auth).send({
        essenceId: tempEssence.id, type: "OUT", ml: 10, reason: "SALE",
      })).status,
    ).toBe(201);
    expect(
      (await request(app).get(`/api/inventory/essence/${tempEssence.id}/movements`).set(auth)).status,
    ).toBe(200);
    expect(
      (await request(app).post("/api/inventory/audit").set(auth).send({
        entityType: "ESSENCE", entityId: tempEssence.id, physicalValue: 85, notes: "test",
      })).status,
    ).toBe(201);
    expect(
      (await request(app).get(`/api/inventory/essence/${tempEssence.id}/stock`).set(auth)).body.data.stockMl,
    ).toBe(85);

    const usersResponse = await request(app).get("/api/users").set(auth);
    expect(usersResponse.status).toBe(200);
    expect(usersResponse.body.data.totalPages).toBeGreaterThanOrEqual(1);
    const listedClient = usersResponse.body.data.users.find((u: { id: string }) => u.id === clientUserId);
    expect(listedClient.loyaltyAccount).toBeTruthy();
    expect(typeof listedClient.gramAccount.totalEarned).toBe("number");
    expect((await request(app).get(`/api/users/${clientUserId}`).set(clientAuth)).status).toBe(200);
    const tamper = await request(app)
      .put(`/api/users/${clientUserId}`)
      .set(clientAuth)
      .send({ role: "ADMIN", active: false, password: "hacked123" });
    expect(tamper.status).toBe(200);
    const clientAfter = await prisma.user.findUnique({ where: { id: clientUserId } });
    expect(clientAfter.role).toBe("CLIENT");
    expect(clientAfter.active).toBe(true);

    expect((await request(app).get(`/api/payments/order/${orderId}`).set(clientAuth)).status).toBe(200);
    expect((await request(app).get("/api/admin/dashboard").set(auth)).status).toBe(200);
    expect((await request(app).get("/api/admin/reports/top-products").set(auth)).status).toBe(200);
    expect((await request(app).get("/api/admin/reports/low-stock").set(auth)).status).toBe(200);
    const gamificationStats = await request(app).get("/api/admin/gamification/stats").set(auth);
    expect(gamificationStats.status).toBe(200);
    expect(typeof gamificationStats.body.data.completedGames).toBe("number");
    expect(typeof gamificationStats.body.data.activeAccounts).toBe("number");
    expect(Array.isArray(gamificationStats.body.data.topGamePlayers)).toBe(true);
    const clientHistory = await request(app).get(`/api/admin/clients/${clientUserId}/history`).set(auth);
    expect(clientHistory.status).toBe(200);
    expect(Array.isArray(clientHistory.body.data.gramTransactions)).toBe(true);
    expect(clientHistory.body.data.loyaltyAccount).toBeTruthy();
    const range = `from=${new Date(Date.now() - 86400000).toISOString()}&to=${new Date(Date.now() + 86400000).toISOString()}`;
    expect((await request(app).get(`/api/admin/reports/daily-sales?${range}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/admin/reports/sales-by-type?${range}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/admin/reports/sales/csv?${range}`).set(auth)).status).toBe(200);

    expect((await request(app).get("/api/pos/sales").set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/pos/sales/${posOrderId}`).set(auth)).status).toBe(200);
    expect((await request(app).get("/api/pos/revenue").set(auth)).status).toBe(200);

    expect((await request(app).get("/api/health")).status).toBe(200);
  });

  it("cubre fichas, gramos, canjes, referidos, retos, favoritos y upload", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const clientAuth = { Authorization: `Bearer ${clientToken}` };

    const tokens = await request(app).get("/api/game-tokens/my").set(clientAuth);
    expect(tokens.status).toBe(200);
    expect(tokens.body.data.pendingTokens.length).toBeGreaterThan(0);
    const tokenId = tokens.body.data.pendingTokens[0].id;

    const play = await request(app)
      .post(`/api/game-tokens/${tokenId}/play`)
      .set(clientAuth)
      .send({ gameType: "ROULETTE" });
    expect(play.status).toBe(200);
    expect(play.body.data.gramsWon).toBeGreaterThanOrEqual(1);

    const replay = await request(app)
      .post(`/api/game-tokens/${tokenId}/play`)
      .set(clientAuth)
      .send({ gameType: "ROULETTE" });
    expect(replay.status).toBe(409);
    expect((await request(app).get("/api/grams/history").set(clientAuth)).status).toBe(200);

    expect(
      (await request(app).post("/api/admin/grams/adjust").set(auth).send({
        userId: clientUserId, delta: 13, reason: "test admin",
      })).status,
    ).toBe(200);
    const pending = await request(app).get("/api/admin/redemptions").set(auth);
    expect(pending.status).toBe(200);
    expect(pending.body.data.redemptions.length).toBeGreaterThan(0);
    const redemptionId = pending.body.data.redemptions[0].id;
    expect(
      (await request(app).patch(`/api/admin/redemptions/${redemptionId}/cancel`).set(auth).send({
        reason: "test cancel",
      })).status,
    ).toBe(200);

    const code = await request(app).get("/api/loyalty/referral-code").set(clientAuth);
    expect(code.status).toBe(200);
    const referred = await request(app).post("/api/auth/register").send({
      name: "Referred Test",
      email: `referred-${Date.now()}@test.com`,
      phone: `+5731${String(Date.now()).slice(-8)}`,
      password: "Referred123#",
      referralCode: code.body.data.code,
    });
    expect(referred.status).toBe(201);
    referredUserId = referred.body.data.user.id;

    const challenge = await request(app).post("/api/admin/challenges").set(auth).send({
      description: "Reto Test",
      gramReward: 2,
      requiredPurchases: 1,
      weekStart: new Date(Date.now() - 86400000).toISOString(),
      weekEnd: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(challenge.status).toBe(201);
    expect((await request(app).get("/api/challenges/current")).status).toBe(200);
    expect((await request(app).get("/api/challenges/my-progress").set(clientAuth)).status).toBe(200);

    expect((await request(app).post("/api/favorites").set(clientAuth).send({ productId })).status).toBe(201);
    expect((await request(app).get("/api/favorites").set(clientAuth)).status).toBe(200);
    expect((await request(app).get("/api/favorites/items").set(clientAuth)).status).toBe(200);
    expect((await request(app).post("/api/favorites").set(clientAuth).send({ productId })).status).toBe(200);

    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
      "base64",
    );
    const upload = await request(app)
      .post("/api/admin/upload")
      .set(auth)
      .attach("image", png, { filename: "test.png", contentType: "image/png" });
    expect(upload.status).toBe(201);

    const badUpload = await request(app)
      .post("/api/admin/upload")
      .set(auth)
      .attach("image", Buffer.from("<html>no</html>"), { filename: "test.png", contentType: "image/png" });
    expect(badUpload.status).toBe(400);

    expect((await request(app).get("/api/admin/invoices").set(auth)).status).toBe(200);
    expect(
      (await request(app).post(`/api/admin/invoices/${orderId}/resend`).set(auth).send({})).status,
    ).toBe(200);
  });

  it("completa reto semanal, ajusta puntos y verifica usuario desde admin", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const clientAuth = { Authorization: `Bearer ${clientToken}` };

    const create = await request(app)
      .post("/api/orders")
      .set(clientAuth)
      .send({ items: [{ productId, quantity: 1 }], paymentMethod: "NEQUI" });
    const challengeOrderId = create.body.data.order.id;
    const challengePaymentId = create.body.data.order.payment.id;

    await request(app)
      .patch(`/api/payments/${challengePaymentId}/status`)
      .set(auth)
      .send({ status: "CONFIRMED" });
    await request(app)
      .patch(`/api/orders/${challengeOrderId}/status`)
      .set(auth)
      .send({ status: "READY" });
    await request(app)
      .patch(`/api/orders/${challengeOrderId}/status`)
      .set(auth)
      .send({ status: "DELIVERED" });

    await new Promise((resolve) => setTimeout(resolve, 250));
    const progress = await request(app)
      .get("/api/challenges/my-progress")
      .set(clientAuth);
    expect(progress.body.data.progress.completed).toBe(true);

    expect(
      (await request(app).post("/api/admin/loyalty/adjust").set(auth).send({
        userId: clientUserId, points: 1000, reason: "ajuste test",
      })).status,
    ).toBe(200);
    expect(
      (await request(app).patch(`/api/users/${referredUserId}/verify`).set(auth)).status,
    ).toBe(200);
  });


  it("cubre endpoints restantes de catalogo, ordenes, canjes y reportes", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const clientAuth = { Authorization: `Bearer ${clientToken}` };

    expect((await request(app).get("/api/products")).status).toBe(200);
    expect((await request(app).get(`/api/products/${productId}`)).status).toBe(200);
    expect((await request(app).get("/api/bottles")).status).toBe(200);

    const family = await request(app)
      .post("/api/essences/families")
      .set(auth)
      .send({ name: "Family Test" });
    expect(family.status).toBe(201);
    expect(
      (await request(app).post("/api/essences/houses").set(auth).send({
        name: "House Test", handle: `housetest${Date.now()}`,
      })).status,
    ).toBe(201);
    const newEssence = await request(app)
      .post("/api/essences")
      .set(auth)
      .send({ name: "Essence CRUD", olfactiveFamilyId: family.body.data.id });
    expect(newEssence.status).toBe(201);
    expect(
      (await request(app).put(`/api/essences/${newEssence.body.data.id}`).set(auth).send({ name: "Essence CRUD 2" })).status,
    ).toBe(200);
    expect(
      (await request(app).delete(`/api/essences/${newEssence.body.data.id}`).set(auth).send({ password: "Admin123#" })).status,
    ).toBe(200);
    expect(
      (await request(app).delete(`/api/admin/products/${createdProductId}`).set(auth).send({ password: "Admin123#" })).status,
    ).toBe(200);

    expect((await request(app).get("/api/orders").set(auth)).status).toBe(200);
    expect((await request(app).get("/api/orders/my-orders").set(clientAuth)).status).toBe(200);
    expect((await request(app).get(`/api/orders/${orderId}`).set(clientAuth)).status).toBe(200);
    expect((await request(app).get(`/api/orders/${orderId}/history`).set(clientAuth)).status).toBe(200);
    expect((await request(app).get(`/api/orders/user/${clientUserId}`).set(auth)).status).toBe(200);

    const bottleStock = await prisma.bottle.create({
      data: { name: "Bottle Stock", type: "STANDARD", material: "Vidrio", capacityMl: 30, stockUnits: 10 },
    });
    expect(
      (await request(app).post("/api/inventory/bottle/movement").set(auth).send({
        bottleId: bottleStock.id, type: "OUT", quantity: 2, reason: "SALE",
      })).status,
    ).toBe(201);
    expect(
      (await request(app).post("/api/inventory/product/movement").set(auth).send({
        productId, type: "OUT", quantity: 1, reason: "SALE",
      })).status,
    ).toBe(201);
    expect(
      (await request(app).post("/api/inventory/product/movement").set(auth).send({
        productId, type: "IN", quantity: 1, reason: "RETURN",
      })).status,
    ).toBe(201);
    expect((await request(app).get(`/api/inventory/bottle/${bottleStock.id}/stock`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/inventory/product/${productId}/stock`).set(auth)).status).toBe(200);

    expect((await request(app).get("/api/redemptions/my").set(clientAuth)).status).toBe(200);
    const pendingRedemptions = await request(app).get("/api/admin/redemptions").set(auth);
    expect(pendingRedemptions.body.data.totalPages).toBeGreaterThanOrEqual(1);
    expect(pendingRedemptions.body.data.redemptions[0].user).toBeTruthy();
    const redemption = pendingRedemptions.body.data.redemptions[0];
    expect(
      (await request(app).patch(`/api/admin/redemptions/${redemption.id}/deliver`).set(auth).send({ notes: "entregado" })).status,
    ).toBe(200);
    expect(
      (await request(app).post("/api/grams/redeem").set(clientAuth).send({
        gramsToRedeem: 1, essenceName: "Test",
      })).status,
    ).toBe(403);

    const pendingOrder = await request(app)
      .post("/api/orders")
      .set(clientAuth)
      .send({ items: [{ productId, quantity: 1 }], paymentMethod: "NEQUI" });
    const pendingOrderId = pendingOrder.body.data.order.id;
    expect(
      (await request(app).post("/api/loyalty/redeem").set(clientAuth).send({
        points: 1000, orderId: pendingOrderId,
      })).status,
    ).toBe(200);
    expect((await request(app).get("/api/loyalty/transactions").set(clientAuth)).status).toBe(200);

    expect((await request(app).get("/api/admin/reports/sales/pdf").set(auth).query({ from: new Date(Date.now() - 86400000).toISOString(), to: new Date(Date.now() + 86400000).toISOString() })).status).toBe(200);
    expect((await request(app).get("/api/admin/reports/inventory/csv").set(auth)).status).toBe(200);
    expect((await request(app).get("/api/admin/reports/clients/csv").set(auth)).status).toBe(200);
    expect((await request(app).post(`/api/admin/invoices/${orderId}/retry`).set(auth)).status).toBe(201);
  });

  it("crea y consulta una orden de invitado sin cuenta", async () => {
    const guestOrder = await request(app).post("/api/orders").send({
      items: [{ productId, quantity: 1 }],
      paymentMethod: "NEQUI",
      walkInClientName: "Cliente Invitado",
      walkInClientEmail: "guest@test.com",
      walkInClientPhone: "3001234567",
      deliveryType: "PICKUP",
    });
    expect(guestOrder.status).toBe(201);
    expect(guestOrder.body.data.order.userId).toBeNull();
    expect(guestOrder.body.data.order.walkInClient).toBe("Cliente Invitado");

    const guestId = guestOrder.body.data.order.id;
    const publicDetail = await request(app).get(`/api/orders/${guestId}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.walkInClientEmail).toBe("guest@test.com");
    expect((await request(app).get(`/api/orders/${guestId}/history`)).status).toBe(200);
    expect((await request(app).get("/api/orders")).status).toBe(401);

    const missingGuestData = await request(app).post("/api/orders").send({
      items: [{ productId, quantity: 1 }],
      paymentMethod: "NEQUI",
    });
    expect(missingGuestData.status).toBe(400);
  });
  it("expone destacados y aplica envío gratis por producto elegible", async () => {
    const highlights = await request(app).get("/api/products/highlights?limit=4");
    expect(highlights.status).toBe(200);
    expect(Array.isArray(highlights.body.data.bestSellers)).toBe(true);
    expect(Array.isArray(highlights.body.data.favorites)).toBe(true);
    expect(Array.isArray(highlights.body.data.newArrivals)).toBe(true);
    expect(Array.isArray(highlights.body.data.recommended)).toBe(true);
    expect(highlights.body.data.bestSellers.length).toBeGreaterThan(0);
    expect(highlights.body.data.dailyPick).toBeTruthy();

    const product = await prisma.product.findFirst({
      where: { active: true, stockUnits: { gt: 0 } },
    });
    expect(product).toBeTruthy();

    await prisma.product.update({
      where: { id: product.id },
      data: { freeShipping: true },
    });

    const freeQuote = await request(app)
      .post("/api/orders/quote")
      .send({
        items: [{ productId: product.id, quantity: 1 }],
        deliveryType: "DELIVERY",
        deliveryAddress: "Calle 10 #20-30, Armenia",
      });
    expect(freeQuote.status).toBe(200);
    expect(freeQuote.body.data.freeShippingApplied).toBe(true);
    expect(freeQuote.body.data.deliveryFee).toBe(0);

    await prisma.product.update({
      where: { id: product.id },
      data: { freeShipping: false },
    });

    const paidQuote = await request(app)
      .post("/api/orders/quote")
      .send({
        items: [{ productId: product.id, quantity: 1 }],
        deliveryType: "DELIVERY",
        deliveryAddress: "Calle 10 #20-30, Armenia",
      });
    expect(paidQuote.status).toBe(200);
    expect(paidQuote.body.data.freeShippingApplied).toBe(false);
    expect(paidQuote.body.data.deliveryFee).toBe(5000);
  });

  it("guarda marca, notas, intensidad y duración en productos y esencias", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const family = await prisma.olfactiveFamily.findFirst();
    expect(family).toBeTruthy();

    const productResponse = await request(app).post("/api/admin/products").set(auth).send({
      name: "Producto Perfil Test",
      productType: "CREAM",
      price: 18000,
      stockUnits: 2,
      brand: "Prestige",
      olfactiveFamilyId: family.id,
      topNotes: ["Bergamota", "Limón"],
      heartNotes: ["Lavanda"],
      baseNotes: ["Ámbar"],
      intensity: 4,
      durationHours: 8,
    });
    expect(productResponse.status).toBe(201);
    expect(productResponse.body.data.brand).toBe("Prestige");
    expect(productResponse.body.data.topNotes).toEqual(["Bergamota", "Limón"]);
    expect(productResponse.body.data.intensity).toBe(4);
    expect(productResponse.body.data.durationHours).toBe(8);

    const essenceResponse = await request(app).post("/api/essences").set(auth).send({
      name: "Esencia Perfil Test",
      olfactiveFamilyId: family.id,
      topNotes: ["Pera"],
      heartNotes: ["Jazmín"],
      baseNotes: ["Cedro"],
      intensity: 3,
      durationHours: 6,
    });
    expect(essenceResponse.status).toBe(201);
    expect(essenceResponse.body.data.topNotes).toEqual(["Pera"]);
    expect(essenceResponse.body.data.intensity).toBe(3);
    expect(essenceResponse.body.data.durationHours).toBe(6);
  });

  it("mantiene coherencia entre endpoints admin de catálogo", async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };

    const essences = await request(app).get("/api/admin/essences?limit=100").set(auth);
    expect(essences.status).toBe(200);
    expect(Array.isArray(essences.body.data.essences)).toBe(true);
    expect(essences.body.data.total).toBeGreaterThan(0);
    expect(essences.body.data.totalPages).toBeGreaterThanOrEqual(1);

    const search = await request(app).get("/api/admin/essences?search=Esencia").set(auth);
    expect(search.status).toBe(200);
    expect(search.body.data.essences.every((item: { name: string }) => item.name.toLowerCase().includes("esencia"))).toBe(true);

    const inactive = await request(app).get("/api/admin/essences?active=false").set(auth);
    expect(inactive.status).toBe(200);

    const incomplete = await request(app).get("/api/admin/products?incomplete=true").set(auth);
    expect(incomplete.status).toBe(200);
    expect(Array.isArray(incomplete.body.data.products)).toBe(true);

    const productSearch = await request(app).get("/api/admin/products?search=Perfil").set(auth);
    expect(productSearch.status).toBe(200);
    expect(productSearch.body.data.total).toBeGreaterThanOrEqual(1);
  });

})