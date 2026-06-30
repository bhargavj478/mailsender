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
  const secure = account.smtpPort === 465;
  const smtpMeta = {
    host: account.smtpHost,
    port: account.smtpPort,
    secure,
    username: account.username,
  };

  let plainPassword: string;
  try {
    plainPassword = decryptPassword(account.encryptedPassword);
  } catch {
    res.json({
      success: false,
      connectionSuccess: false,
      authSuccess: false,
      message: "Failed to decrypt SMTP password",
      ...smtpMeta,
      latencyMs: null,
    });
    return;
  }

  const transporter = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure,
    auth: { user: account.username, pass: plainPassword },
    tls: { rejectUnauthorized: false },
  });

  let connectionSuccess = false;
  let authSuccess = false;
  let verifyError: string | null = null;

  try {
    await transporter.verify();
    connectionSuccess = true;
    authSuccess = true;
  } catch (err) {
    verifyError = err instanceof Error ? err.message : "Connection failed";
    const msg = verifyError.toLowerCase();
    connectionSuccess = !msg.includes("connect") && !msg.includes("econnrefused") && !msg.includes("timeout");
    authSuccess = false;
  }

  const { to, subject } = (req.body ?? {}) as { to?: string; subject?: string };

  if (!connectionSuccess || !authSuccess) {
    res.json({
      success: false,
      connectionSuccess,
      authSuccess,
      message: verifyError ?? "SMTP verification failed",
      ...smtpMeta,
      latencyMs: Date.now() - start,
    });
    return;
  }

  if (!to) {
    res.json({
      success: true,
      connectionSuccess: true,
      authSuccess: true,
      message: "SMTP connection and authentication successful",
      ...smtpMeta,
      latencyMs: Date.now() - start,
    });
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: `"${account.name}" <${account.email}>`,
      to,
      subject: subject || "MailFlow Test Email",
      html: `<p>This is a test email from <strong>MailFlow</strong> sent via <code>${account.smtpHost}:${account.smtpPort}</code>.</p><p>If you received this, your SMTP configuration is working correctly.</p>`,
      text: `This is a test email from MailFlow sent via ${account.smtpHost}:${account.smtpPort}. If you received this, your SMTP configuration is working correctly.`,
    });

    res.json({
      success: true,
      connectionSuccess: true,
      authSuccess: true,
      emailSent: true,
      message: "Test email sent successfully",
      ...smtpMeta,
      recipient: to,
      messageId: info.messageId,
      response: info.response,
      responseCode: info.response?.split(" ")[0] ?? "",
      accepted: info.accepted,
      rejected: info.rejected,
      latencyMs: Date.now() - start,
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Failed to send test email";
    const code = (err as any)?.responseCode ?? (err as any)?.code ?? "";
    res.json({
      success: false,
      connectionSuccess: true,
      authSuccess: true,
      emailSent: false,
      message: errorMsg,
      ...smtpMeta,
      recipient: to,
      responseCode: String(code),
      latencyMs: Date.now() - start,
    });
  }
});

router.post("/email-accounts/:id/toggle", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [account] = await db.select().from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.id, id), eq(emailAccountsTable.userId, req.userId!))).limit(1);
  if (!account) { res.status(404).json({ error: "Not found" }); return; }
  const [updated] = await db.update(emailAccountsTable)
    .set({ isEnabled: !account.isEnabled, updatedAt: new Date() })
    .where(eq(emailAccountsTable.id, id)).returning();
  res.json(sanitizeAccount(updated));
});

export default router;
