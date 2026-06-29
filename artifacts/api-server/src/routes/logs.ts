import { Router } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, sendingLogsTable, campaignsTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

const router = Router();
router.use(authenticate);

router.get("/logs", async (req: AuthRequest, res) => {
  const { campaignId, status, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(200, Math.max(1, parseInt(limit)));
  const offset = (pageNum - 1) * limitNum;

  let whereClause = sql`${campaignsTable.userId} = ${req.userId}`;
  if (campaignId) {
    whereClause = and(whereClause, eq(sendingLogsTable.campaignId, parseInt(campaignId))) as typeof whereClause;
  }
  if (status) {
    whereClause = and(whereClause, eq(sendingLogsTable.status, status)) as typeof whereClause;
  }

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sendingLogsTable)
    .innerJoin(campaignsTable, eq(sendingLogsTable.campaignId, campaignsTable.id))
    .where(whereClause);

  const logs = await db
    .select({ log: sendingLogsTable })
    .from(sendingLogsTable)
    .innerJoin(campaignsTable, eq(sendingLogsTable.campaignId, campaignsTable.id))
    .where(whereClause)
    .orderBy(sql`${sendingLogsTable.createdAt} desc`)
    .limit(limitNum)
    .offset(offset);

  res.json({ logs: logs.map(l => l.log), total: Number(total), page: pageNum, limit: limitNum });
});

export default router;
