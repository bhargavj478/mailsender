import { Router } from "express";
import { eq, and, gte, count, sum, sql } from "drizzle-orm";
import { db, campaignsTable, sendingLogsTable, emailAccountsTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";
import { subDays, format, startOfWeek, addWeeks } from "date-fns";

const router = Router();
router.use(authenticate);

router.get("/dashboard/stats", async (req: AuthRequest, res) => {
  const userId = req.userId!;

  const [campaignStats] = await db
    .select({
      total: count(),
      scheduled: sql<number>`count(*) filter (where status = 'queued')`,
      sent: sql<number>`sum(sent_count)`,
      delivered: sql<number>`sum(delivered_count)`,
      bounces: sql<number>`sum(bounce_count)`,
      opens: sql<number>`sum(open_count)`,
      clicks: sql<number>`sum(click_count)`,
    })
    .from(campaignsTable)
    .where(eq(campaignsTable.userId, userId));

  const [accountCount] = await db
    .select({ count: count() })
    .from(emailAccountsTable)
    .where(and(eq(emailAccountsTable.userId, userId), eq(emailAccountsTable.isEnabled, true)));

  const totalSent = Number(campaignStats.sent) || 0;
  const totalDelivered = Number(campaignStats.delivered) || 0;
  const totalOpens = Number(campaignStats.opens) || 0;
  const totalClicks = Number(campaignStats.clicks) || 0;

  res.json({
    totalCampaigns: campaignStats.total || 0,
    emailsScheduled: Number(campaignStats.scheduled) || 0,
    emailsSent: totalSent,
    emailsDelivered: totalDelivered,
    bounces: Number(campaignStats.bounces) || 0,
    replies: 0,
    openRate: totalDelivered > 0 ? +(totalOpens / totalDelivered * 100).toFixed(1) : 0,
    clickRate: totalDelivered > 0 ? +(totalClicks / totalDelivered * 100).toFixed(1) : 0,
    connectedAccounts: accountCount.count || 0,
  });
});

router.get("/dashboard/daily-graph", async (req: AuthRequest, res) => {
  const userId = req.userId!;
  const points = [];
  for (let i = 29; i >= 0; i--) {
    const day = subDays(new Date(), i);
    const dayStr = format(day, "yyyy-MM-dd");
    const start = new Date(dayStr + "T00:00:00Z");
    const end = new Date(dayStr + "T23:59:59Z");
    const [stats] = await db
      .select({
        sent: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'sent' or ${sendingLogsTable.status} = 'delivered')`,
        delivered: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'delivered')`,
        failed: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'failed')`,
      })
      .from(sendingLogsTable)
      .innerJoin(campaignsTable, eq(sendingLogsTable.campaignId, campaignsTable.id))
      .where(and(eq(campaignsTable.userId, userId), gte(sendingLogsTable.createdAt, start)));
    points.push({ label: format(day, "MMM d"), sent: Number(stats?.sent) || 0, delivered: Number(stats?.delivered) || 0, failed: Number(stats?.failed) || 0 });
  }
  res.json(points);
});

router.get("/dashboard/weekly-graph", async (req: AuthRequest, res) => {
  const userId = req.userId!;
  const points = [];
  for (let i = 11; i >= 0; i--) {
    const weekStart = startOfWeek(subDays(new Date(), i * 7));
    const weekEnd = addWeeks(weekStart, 1);
    const [stats] = await db
      .select({
        sent: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'sent' or ${sendingLogsTable.status} = 'delivered')`,
        delivered: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'delivered')`,
        failed: sql<number>`count(*) filter (where ${sendingLogsTable.status} = 'failed')`,
      })
      .from(sendingLogsTable)
      .innerJoin(campaignsTable, eq(sendingLogsTable.campaignId, campaignsTable.id))
      .where(and(eq(campaignsTable.userId, userId), gte(sendingLogsTable.createdAt, weekStart)));
    points.push({ label: format(weekStart, "MMM d"), sent: Number(stats?.sent) || 0, delivered: Number(stats?.delivered) || 0, failed: Number(stats?.failed) || 0 });
  }
  res.json(points);
});

router.get("/dashboard/recent-campaigns", async (req: AuthRequest, res) => {
  const campaigns = await db
    .select()
    .from(campaignsTable)
    .where(eq(campaignsTable.userId, req.userId!))
    .orderBy(sql`created_at desc`)
    .limit(5);
  res.json(campaigns.map(c => ({
    id: c.id, name: c.name, status: c.status,
    sent: c.sentCount, total: c.totalContacts,
    openRate: c.deliveredCount > 0 ? +(c.openCount / c.deliveredCount * 100).toFixed(1) : null,
    createdAt: c.createdAt,
  })));
});

router.get("/dashboard/sending-health", async (req: AuthRequest, res) => {
  const accounts = await db.select().from(emailAccountsTable).where(eq(emailAccountsTable.userId, req.userId!));
  const accountHealths = accounts.map(a => ({
    id: a.id, email: a.email,
    status: a.isEnabled ? (a.sentToday >= a.dailyLimit ? "limit_reached" : "healthy") : "disabled",
    sentToday: a.sentToday, dailyLimit: a.dailyLimit, bounceRate: null,
  }));
  const overall = accountHealths.every(a => a.status === "healthy") ? "good" :
    accountHealths.some(a => a.status === "healthy") ? "degraded" : "poor";
  res.json({ overall, accounts: accountHealths });
});

export default router;
