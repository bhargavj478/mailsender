import { Router } from "express";
import { eq, and, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import {
  db,
  campaignsTable,
  sendingLogsTable,
  contactListMembersTable,
  contactsTable,
  templatesTable,
  emailAccountsTable,
} from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";
import { decryptPassword } from "../lib/auth";

const router = Router();
router.use(authenticate);

router.get("/campaigns", async (req: AuthRequest, res) => {
  const { status, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
  const offset = (pageNum - 1) * limitNum;

  let whereClause = eq(campaignsTable.userId, req.userId!);
  if (status) {
    whereClause = and(whereClause, eq(campaignsTable.status, status)) as typeof whereClause;
  }

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(campaignsTable).where(whereClause);
  const campaigns = await db.select().from(campaignsTable).where(whereClause)
    .orderBy(sql`created_at desc`).limit(limitNum).offset(offset);

  res.json({ campaigns, total: Number(total), page: pageNum, limit: limitNum });
});

router.post("/campaigns", async (req: AuthRequest, res) => {
  const { name, emailAccountId, listId, templateId, subject, scheduledAt, timezone, delaySeconds, randomDelayMin, randomDelayMax, maxPerHour, maxPerDay, trackOpens, trackClicks } = req.body;
  if (!name || !emailAccountId || !listId || !templateId || !subject) {
    res.status(400).json({ error: "Required fields missing" });
    return;
  }
  const [campaign] = await db.insert(campaignsTable).values({
    userId: req.userId!, name, emailAccountId, listId, templateId, subject,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
    timezone: timezone || "UTC",
    delaySeconds: delaySeconds || 60,
    randomDelayMin: randomDelayMin || null,
    randomDelayMax: randomDelayMax || null,
    maxPerHour: maxPerHour || 50,
    maxPerDay: maxPerDay || 500,
    trackOpens: trackOpens !== false,
    trackClicks: trackClicks !== false,
  }).returning();
  res.status(201).json(campaign);
});

router.get("/campaigns/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
  res.json(campaign);
});

router.patch("/campaigns/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [existing] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!existing) { res.status(404).json({ error: "Not found" }); return; }
  const updates = { ...req.body, updatedAt: new Date() };
  if (updates.scheduledAt) updates.scheduledAt = new Date(updates.scheduledAt);
  const [updated] = await db.update(campaignsTable).set(updates).where(eq(campaignsTable.id, id)).returning();
  res.json(updated);
});

router.delete("/campaigns/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(campaignsTable).where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!)));
  res.status(204).send();
});

function computeDelayMs(campaign: typeof campaignsTable.$inferSelect): number {
  if (campaign.randomDelayMin != null && campaign.randomDelayMax != null && campaign.randomDelayMax > campaign.randomDelayMin) {
    const min = campaign.randomDelayMin * 1000;
    const max = campaign.randomDelayMax * 1000;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
  return (campaign.delaySeconds || 60) * 1000;
}

async function waitForResume(campaignId: number): Promise<boolean> {
  while (true) {
    await new Promise(r => setTimeout(r, 5000));
    const [c] = await db.select({ status: campaignsTable.status })
      .from(campaignsTable).where(eq(campaignsTable.id, campaignId)).limit(1);
    if (!c || c.status === "cancelled") return false;
    if (c.status !== "paused") return true;
  }
}

async function sendCampaignEmails(campaignId: number): Promise<void> {
  const [campaign] = await db.select().from(campaignsTable)
    .where(eq(campaignsTable.id, campaignId)).limit(1);
  if (!campaign) return;

  const [account] = await db.select().from(emailAccountsTable)
    .where(eq(emailAccountsTable.id, campaign.emailAccountId)).limit(1);

  if (!account) {
    await db.update(campaignsTable)
      .set({ status: "failed", updatedAt: new Date() })
      .where(eq(campaignsTable.id, campaignId));
    await db.update(sendingLogsTable)
      .set({ status: "failed", errorMessage: "Email account not found", smtpResponse: JSON.stringify({ error: "Email account not found" }), sentAt: new Date() })
      .where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));
    return;
  }

  if (!account.isEnabled) {
    await db.update(campaignsTable)
      .set({ status: "failed", updatedAt: new Date() })
      .where(eq(campaignsTable.id, campaignId));
    await db.update(sendingLogsTable)
      .set({ status: "failed", errorMessage: "Email account is disabled", smtpResponse: JSON.stringify({ error: "Email account is disabled" }), sentAt: new Date() })
      .where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));
    return;
  }

  let plainPassword: string;
  try {
    plainPassword = decryptPassword(account.encryptedPassword);
  } catch (err) {
    const msg = "Failed to decrypt SMTP password";
    await db.update(campaignsTable).set({ status: "failed", updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));
    await db.update(sendingLogsTable)
      .set({ status: "failed", errorMessage: msg, smtpResponse: JSON.stringify({ error: msg }), sentAt: new Date() })
      .where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));
    return;
  }

  const secure = account.smtpPort === 465;
  const transporter = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure,
    auth: { user: account.username, pass: plainPassword },
    tls: { rejectUnauthorized: false },
  });

  const smtpMeta = { host: account.smtpHost, port: account.smtpPort, secure, username: account.username };

  try {
    await transporter.verify();
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "SMTP verification failed";
    const detail = JSON.stringify({ ...smtpMeta, authSuccess: false, connectionSuccess: false, error: errorMsg });
    await db.update(campaignsTable)
      .set({ status: "failed", updatedAt: new Date() })
      .where(eq(campaignsTable.id, campaignId));
    await db.update(sendingLogsTable)
      .set({ status: "failed", errorMessage: `SMTP connection failed: ${errorMsg}`, smtpResponse: detail, sentAt: new Date() })
      .where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));
    return;
  }

  const [template] = await db.select().from(templatesTable)
    .where(eq(templatesTable.id, campaign.templateId)).limit(1);
  if (!template) {
    await db.update(campaignsTable).set({ status: "failed", updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));
    return;
  }

  const pendingLogs = await db
    .select({ id: sendingLogsTable.id, contactId: sendingLogsTable.contactId })
    .from(sendingLogsTable)
    .where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));

  await db.update(campaignsTable)
    .set({ status: "sending", updatedAt: new Date() })
    .where(eq(campaignsTable.id, campaignId));

  for (let i = 0; i < pendingLogs.length; i++) {
    const logEntry = pendingLogs[i];

    const [current] = await db.select({ status: campaignsTable.status })
      .from(campaignsTable).where(eq(campaignsTable.id, campaignId)).limit(1);
    if (!current || current.status === "cancelled") break;
    if (current.status === "paused") {
      const resumed = await waitForResume(campaignId);
      if (!resumed) break;
    }

    if (i > 0) {
      await new Promise(r => setTimeout(r, computeDelayMs(campaign)));
    }

    const sentAt = new Date();
    let recipientEmail = "unknown@example.com";
    let contactName = "";

    if (logEntry.contactId) {
      const [contact] = await db.select().from(contactsTable)
        .where(eq(contactsTable.id, logEntry.contactId)).limit(1);
      if (contact) {
        recipientEmail = contact.email;
        contactName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");
      }
    }

    const substituteVars = (s: string) =>
      s.replace(/\{\{name\}\}/gi, contactName || recipientEmail)
       .replace(/\{\{email\}\}/gi, recipientEmail)
       .replace(/\{\{first_name\}\}/gi, contactName.split(" ")[0] || recipientEmail);

    const htmlBody = substituteVars(template.body || "");
    const textBody = substituteVars(template.plainText || "");

    try {
      const info = await transporter.sendMail({
        from: `"${account.name}" <${account.email}>`,
        to: recipientEmail,
        subject: substituteVars(campaign.subject),
        html: htmlBody || undefined,
        text: textBody || undefined,
      });

      const smtpResponse = JSON.stringify({
        ...smtpMeta,
        authSuccess: true,
        connectionSuccess: true,
        messageId: info.messageId,
        response: info.response,
        responseCode: info.response?.split(" ")[0] ?? "",
        accepted: info.accepted,
        rejected: info.rejected,
        recipient: recipientEmail,
        timestamp: sentAt.toISOString(),
      });

      await db.update(sendingLogsTable).set({
        status: "sent",
        recipientEmail,
        senderEmail: account.email,
        smtpResponse,
        sentAt,
      }).where(eq(sendingLogsTable.id, logEntry.id));

      await db.update(campaignsTable).set({
        sentCount: sql`sent_count + 1`,
        updatedAt: new Date(),
      }).where(eq(campaignsTable.id, campaignId));

      await db.update(emailAccountsTable).set({
        sentToday: sql`sent_today + 1`,
        updatedAt: new Date(),
      }).where(eq(emailAccountsTable.id, account.id));

    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Unknown SMTP error";
      const code = (err as any)?.responseCode ?? (err as any)?.code ?? "";
      const smtpResponse = JSON.stringify({
        ...smtpMeta,
        authSuccess: true,
        connectionSuccess: true,
        error: errorMsg,
        responseCode: String(code),
        recipient: recipientEmail,
        timestamp: sentAt.toISOString(),
      });

      await db.update(sendingLogsTable).set({
        status: "failed",
        recipientEmail,
        senderEmail: account.email,
        errorMessage: errorMsg,
        smtpResponse,
        sentAt,
      }).where(eq(sendingLogsTable.id, logEntry.id));

      await db.update(campaignsTable).set({
        failedCount: sql`failed_count + 1`,
        updatedAt: new Date(),
      }).where(eq(campaignsTable.id, campaignId));
    }
  }

  const [finalCampaign] = await db.select({ status: campaignsTable.status })
    .from(campaignsTable).where(eq(campaignsTable.id, campaignId)).limit(1);
  if (finalCampaign && finalCampaign.status === "sending") {
    await db.update(campaignsTable)
      .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(eq(campaignsTable.id, campaignId));
  }
}

async function queueCampaign(campaignId: number, userId: number): Promise<void> {
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, campaignId), eq(campaignsTable.userId, userId))).limit(1);
  if (!campaign) return;

  if (!["draft", "failed"].includes(campaign.status)) {
    return;
  }

  const members = await db
    .select({ contactId: contactListMembersTable.contactId })
    .from(contactListMembersTable)
    .where(eq(contactListMembersTable.listId, campaign.listId));

  if (members.length === 0) {
    return;
  }

  const [account] = await db.select().from(emailAccountsTable)
    .where(eq(emailAccountsTable.id, campaign.emailAccountId)).limit(1);
  if (!account) return;

  await db.update(campaignsTable)
    .set({ totalContacts: members.length, status: "queued", sentCount: 0, failedCount: 0, deliveredCount: 0, updatedAt: new Date() })
    .where(eq(campaignsTable.id, campaignId));

  await db.delete(sendingLogsTable).where(eq(sendingLogsTable.campaignId, campaignId));

  await db.insert(sendingLogsTable).values(
    members.map(m => ({
      campaignId,
      contactId: m.contactId,
      recipientEmail: "pending@mailflow.app",
      senderEmail: account.email,
      status: "pending",
    }))
  );

  sendCampaignEmails(campaignId).catch(() => {});
}

router.post("/campaigns/:id/send", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
  if (!["draft", "failed"].includes(campaign.status)) {
    res.status(400).json({ error: `Cannot send a campaign with status '${campaign.status}'` });
    return;
  }
  await queueCampaign(id, req.userId!);
  const [updated] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id)).limit(1);
  res.json(updated);
});

router.post("/campaigns/:id/pause", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable)
    .set({ status: "paused", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/resume", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable)
    .set({ status: "sending", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/cancel", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/clone", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [original] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!original) { res.status(404).json({ error: "Not found" }); return; }
  const {
    id: _id, createdAt: _ca, updatedAt: _ua,
    sentCount: _s, deliveredCount: _d, failedCount: _f,
    openCount: _o, clickCount: _cl, completedAt: _co,
    status: _st, totalContacts: _tc, bounceCount: _bc, spamCount: _sc,
    ...rest
  } = original;
  const [clone] = await db.insert(campaignsTable)
    .values({ ...rest, name: `${original.name} (Copy)`, status: "draft" })
    .returning();
  res.status(201).json(clone);
});

router.get("/campaigns/:id/progress", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

  const [logStats] = await db.select({
    sent: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'sent')`,
    delivered: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'delivered')`,
    failed: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'failed')`,
    pending: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'pending')`,
  }).from(sendingLogsTable).where(eq(sendingLogsTable.campaignId, id));

  const total = campaign.totalContacts || 0;
  const sent = Number(logStats?.sent) || 0;
  const delivered = Number(logStats?.delivered) || 0;
  const failed = Number(logStats?.failed) || 0;
  const pending = Number(logStats?.pending) || 0;
  const progressPct = total > 0 ? +(( (sent + delivered + failed) / total) * 100).toFixed(1) : 0;

  const delayMs = campaign.delaySeconds * 1000;
  const remaining = pending;
  const estimatedCompletionAt = remaining > 0 && campaign.status === "sending"
    ? new Date(Date.now() + remaining * delayMs)
    : null;

  res.json({
    id, status: campaign.status, total,
    sent, delivered, failed, pending,
    progressPct, estimatedCompletionAt,
  });
});

router.get("/campaigns/:id/report", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

  const openRate = campaign.sentCount > 0 ? +(campaign.openCount / campaign.sentCount * 100).toFixed(1) : 0;
  const clickRate = campaign.sentCount > 0 ? +(campaign.clickCount / campaign.sentCount * 100).toFixed(1) : 0;
  const bounceRate = campaign.sentCount > 0 ? +(campaign.bounceCount / campaign.sentCount * 100).toFixed(1) : 0;
  const failRate = campaign.totalContacts > 0 ? +(campaign.failedCount / campaign.totalContacts * 100).toFixed(1) : 0;

  res.json({
    campaignId: id, name: campaign.name,
    totalEmails: campaign.totalContacts,
    sent: campaign.sentCount, delivered: campaign.deliveredCount, failed: campaign.failedCount,
    opened: campaign.openCount, clicked: campaign.clickCount,
    bounced: campaign.bounceCount, spamComplaints: campaign.spamCount,
    openRate, clickRate, bounceRate, failRate,
    timeline: [],
  });
});

export default router;
