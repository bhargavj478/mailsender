import { Router } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, campaignsTable, sendingLogsTable, contactListMembersTable, contactsTable, templatesTable, emailAccountsTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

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

async function queueCampaign(campaignId: number, userId: number) {
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, campaignId), eq(campaignsTable.userId, userId))).limit(1);
  if (!campaign) return;

  const members = await db.select({ contactId: contactListMembersTable.contactId })
    .from(contactListMembersTable).where(eq(contactListMembersTable.listId, campaign.listId));

  const [account] = await db.select().from(emailAccountsTable).where(eq(emailAccountsTable.id, campaign.emailAccountId)).limit(1);
  if (!account) return;

  await db.update(campaignsTable).set({ totalContacts: members.length, status: "queued", updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));

  await db.insert(sendingLogsTable).values(
    members.map(m => ({
      campaignId, contactId: m.contactId,
      recipientEmail: "pending@mailflow.app",
      senderEmail: account.email, status: "pending",
    }))
  );

  simulateSending(campaignId, userId, campaign.delaySeconds);
}

async function simulateSending(campaignId: number, userId: number, delaySeconds: number) {
  const logs = await db.select({ id: sendingLogsTable.id, contactId: sendingLogsTable.contactId })
    .from(sendingLogsTable).where(and(eq(sendingLogsTable.campaignId, campaignId), eq(sendingLogsTable.status, "pending")));

  await db.update(campaignsTable).set({ status: "sending", updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));

  const processLog = async (logEntry: { id: number; contactId: number | null }, index: number) => {
    const waitMs = index * (delaySeconds * 1000) + Math.random() * 2000;
    await new Promise(r => setTimeout(r, Math.min(waitMs, 5000)));

    const [campaign] = await db.select({ status: campaignsTable.status }).from(campaignsTable).where(eq(campaignsTable.id, campaignId)).limit(1);
    if (!campaign || campaign.status === "cancelled" || campaign.status === "paused") return;

    const success = Math.random() > 0.05;
    const status = success ? "delivered" : "failed";

    let recipientEmail = "unknown@mailflow.app";
    if (logEntry.contactId) {
      const [contact] = await db.select({ email: contactsTable.email }).from(contactsTable).where(eq(contactsTable.id, logEntry.contactId)).limit(1);
      if (contact) recipientEmail = contact.email;
    }

    await db.update(sendingLogsTable).set({
      status, recipientEmail,
      smtpResponse: success ? "250 OK: Message accepted" : "550 Mailbox not found",
      sentAt: new Date(),
    }).where(eq(sendingLogsTable.id, logEntry.id));

    const increment = success
      ? { sentCount: sql`sent_count + 1`, deliveredCount: sql`delivered_count + 1` }
      : { sentCount: sql`sent_count + 1`, failedCount: sql`failed_count + 1` };
    await db.update(campaignsTable).set({ ...increment as Record<string, unknown>, updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));
  };

  for (let i = 0; i < logs.length; i++) {
    processLog(logs[i], i).catch(() => {});
  }

  setTimeout(async () => {
    const [c] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId)).limit(1);
    if (c && c.status === "sending") {
      await db.update(campaignsTable).set({ status: "completed", completedAt: new Date(), updatedAt: new Date() }).where(eq(campaignsTable.id, campaignId));
    }
  }, logs.length * Math.min(delaySeconds * 1000, 5000) + 10000);
}

router.post("/campaigns/:id/send", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
  await queueCampaign(id, req.userId!);
  const [updated] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id)).limit(1);
  res.json(updated);
});

router.post("/campaigns/:id/pause", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable).set({ status: "paused", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/resume", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable).set({ status: "sending", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/cancel", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [updated] = await db.update(campaignsTable).set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.post("/campaigns/:id/clone", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [original] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!original) { res.status(404).json({ error: "Not found" }); return; }
  const { id: _id, createdAt: _ca, updatedAt: _ua, sentCount: _s, deliveredCount: _d, failedCount: _f, openCount: _o, clickCount: _cl, completedAt: _co, status: _st, totalContacts: _tc, ...rest } = original;
  const [clone] = await db.insert(campaignsTable).values({ ...rest, name: `${original.name} (Copy)`, status: "draft" }).returning();
  res.status(201).json(clone);
});

router.get("/campaigns/:id/progress", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

  const [logStats] = await db.select({
    sent: sql<number>`count(*) filter (where status in ('sent','delivered'))`,
    delivered: sql<number>`count(*) filter (where status = 'delivered')`,
    failed: sql<number>`count(*) filter (where status = 'failed')`,
    retrying: sql<number>`count(*) filter (where status = 'retrying')`,
    pending: sql<number>`count(*) filter (where status = 'pending')`,
  }).from(sendingLogsTable).where(eq(sendingLogsTable.campaignId, id));

  const total = campaign.totalContacts || 0;
  const sent = Number(logStats?.sent) || 0;
  const progressPct = total > 0 ? +(sent / total * 100).toFixed(1) : 0;

  const delayMs = campaign.delaySeconds * 1000;
  const remaining = total - sent;
  const estimatedCompletionAt = remaining > 0 && campaign.status === "sending"
    ? new Date(Date.now() + remaining * delayMs) : null;

  res.json({
    id, status: campaign.status, total, sent,
    delivered: Number(logStats?.delivered) || 0,
    failed: Number(logStats?.failed) || 0,
    retrying: Number(logStats?.retrying) || 0,
    pending: Number(logStats?.pending) || 0,
    progressPct, estimatedCompletionAt,
  });
});

router.get("/campaigns/:id/report", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.userId!))).limit(1);
  if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

  const openRate = campaign.deliveredCount > 0 ? +(campaign.openCount / campaign.deliveredCount * 100).toFixed(1) : 0;
  const clickRate = campaign.deliveredCount > 0 ? +(campaign.clickCount / campaign.deliveredCount * 100).toFixed(1) : 0;
  const bounceRate = campaign.sentCount > 0 ? +(campaign.bounceCount / campaign.sentCount * 100).toFixed(1) : 0;

  res.json({
    campaignId: id, name: campaign.name,
    totalEmails: campaign.totalContacts,
    sent: campaign.sentCount, delivered: campaign.deliveredCount, failed: campaign.failedCount,
    opened: campaign.openCount, clicked: campaign.clickCount,
    bounced: campaign.bounceCount, spamComplaints: campaign.spamCount,
    openRate, clickRate, bounceRate,
    timeline: [],
  });
});

export default router;
