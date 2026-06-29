import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, userSettingsTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

const router = Router();
router.use(authenticate);

router.get("/settings", async (req: AuthRequest, res) => {
  let [settings] = await db.select().from(userSettingsTable).where(eq(userSettingsTable.userId, req.userId!)).limit(1);
  if (!settings) {
    [settings] = await db.insert(userSettingsTable).values({ userId: req.userId! }).returning();
  }
  res.json(settings);
});

router.patch("/settings", async (req: AuthRequest, res) => {
  let [existing] = await db.select().from(userSettingsTable).where(eq(userSettingsTable.userId, req.userId!)).limit(1);
  if (!existing) {
    [existing] = await db.insert(userSettingsTable).values({ userId: req.userId! }).returning();
  }
  const [updated] = await db.update(userSettingsTable).set(req.body).where(eq(userSettingsTable.id, existing.id)).returning();
  res.json(updated);
});

export default router;
