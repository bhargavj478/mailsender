import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db, emailAccountsTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";
import { encryptPassword, decryptPassword } from "../lib/auth";
import nodemailer from "nodemailer";

const router = Router();
router.use(authenticate);

function sanitizeAccount(a: typeof emailAccountsTable.$inferSelect) {
  const { encryptedPassword, ...rest } = a;
  return rest;
}

router.get("/email-accounts", async (req: AuthRequest, res) => {
  const accounts = await db.select().from(emailAccountsTable).where(eq(emailAccountsTable.userId, req.userId!));
  res.json(accounts.map(sanitizeAccount));
});

router.post("/email-accounts", async (req: AuthRequest, res) => {
  const { name, email, smtpHost, smtpPort, username, password, provider, dailyLimit, hourlyLimit, isDefault } = req.body;
  if (!name || !email || !smtpHost || !smtpPort || !username || !password) {
    res.status(400).json({ error: "Required fields missing" });
    return;
  }
  if (isDefault) {
    await db.update(emailAccountsTable).set({ isDefault: false }).where(eq(emailAccountsTable.userId, req.userId!));
  }
  const encryptedPassword = encryptPassword(password);
  const [account] = await db.insert(emailAccountsTable).values({
    userId: req.userId!, name, email, smtpHost, smtpPort, username,
    encryptedPassword, provider: provider || null,
    dailyLimit: dailyLimit || 500, hourlyLimit: hourlyLimit || 50,
    isDefault: isDefault || false,
  }).returning();
  res.status(201).json(sanitizeAccount(account));
});

router.get("/email-accounts/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [account] = await db.select().from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!))).limit(1);
  if (!account) { res.status(404).json({ error: "Not found" }); return; }
  res.json(sanitizeAccount(account));
});

router.patch("/email-accounts/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [existing] = await db.select().from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!))).limit(1);
  if (!existing) { res.status(404).json({ error: "Not found" }); return; }
  const { password, isDefault, ...rest } = req.body;
  if (isDefault) {
    await db.update(emailAccountsTable).set({ isDefault: false }).where(eq(emailAccountsTable.userId, req.userId!));
  }
  const updates: Record<string, unknown> = { ...rest, updatedAt: new Date() };
  if (password) updates.encryptedPassword = encryptPassword(password);
  if (isDefault !== undefined) updates.isDefault = isDefault;
  const [updated] = await db.update(emailAccountsTable).set(updates).where(eq(emailAccountsTable.id, id)).returning();
  res.json(sanitizeAccount(updated));
});

router.delete("/email-accounts/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(emailAccountsTable).where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!)));
  res.status(204).send();
});

router.post("/email-accounts/:id/test", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [account] = await db.select().from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!))).limit(1);
  if (!account) { res.status(404).json({ error: "Not found" }); return; }
  const start = Date.now();
  try {
    const plainPassword = decryptPassword(account.encryptedPassword);
    const transporter = nodemailer.createTransport({
      host: account.smtpHost, port: account.smtpPort,
      secure: account.smtpPort === 465,
      auth: { user: account.username, pass: plainPassword },
    });
    await transporter.verify();
    res.json({ success: true, message: "Connection successful", latencyMs: Date.now() - start });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Connection failed";
    res.json({ success: false, message: msg, latencyMs: null });
  }
});

router.post("/email-accounts/:id/toggle", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [account] = await db.select().from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!))).limit(1);
  if (!account) { res.status(404).json({ error: "Not found" }); return; }
  const [updated] = await db.update(emailAccountsTable).set({ isEnabled: !account.isEnabled, updatedAt: new Date() })
    .where(eq(emailAccountsTable.id, id)).returning();
  res.json(sanitizeAccount(updated));
});

export default router;
