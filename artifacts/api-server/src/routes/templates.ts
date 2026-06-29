import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db, templatesTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

const router = Router();
router.use(authenticate);

function renderTemplate(body: string, subject: string, data: Record<string, string> = {}) {
  const vars: Record<string, string> = {
    "First Name": data.firstName || "John",
    "Last Name": data.lastName || "Doe",
    Company: data.company || "Acme Corp",
    Website: data.website || "https://example.com",
    Email: data.email || "john@example.com",
    ...data,
  };
  let renderedBody = body;
  let renderedSubject = subject;
  Object.entries(vars).forEach(([k, v]) => {
    const re = new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "gi");
    renderedBody = renderedBody.replace(re, v);
    renderedSubject = renderedSubject.replace(re, v);
  });
  return { body: renderedBody, subject: renderedSubject };
}

router.get("/templates", async (req: AuthRequest, res) => {
  const templates = await db.select().from(templatesTable).where(eq(templatesTable.userId, req.userId!));
  res.json(templates);
});

router.post("/templates", async (req: AuthRequest, res) => {
  const { name, subject, bodyType, body, plainText } = req.body;
  if (!name || !subject || !bodyType || body === undefined) {
    res.status(400).json({ error: "name, subject, bodyType, body required" });
    return;
  }
  const [template] = await db.insert(templatesTable).values({
    userId: req.userId!, name, subject, bodyType, body, plainText,
  }).returning();
  res.status(201).json(template);
});

router.get("/templates/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [template] = await db.select().from(templatesTable)
    .where(and(eq(templatesTable.id, id), eq(templatesTable.userId, req.userId!))).limit(1);
  if (!template) { res.status(404).json({ error: "Not found" }); return; }
  res.json(template);
});

router.patch("/templates/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [existing] = await db.select().from(templatesTable)
    .where(and(eq(templatesTable.id, id), eq(templatesTable.userId, req.userId!))).limit(1);
  if (!existing) { res.status(404).json({ error: "Not found" }); return; }
  const [updated] = await db.update(templatesTable).set({ ...req.body, updatedAt: new Date() })
    .where(eq(templatesTable.id, id)).returning();
  res.json(updated);
});

router.delete("/templates/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(templatesTable).where(and(eq(templatesTable.id, id), eq(templatesTable.userId, req.userId!)));
  res.status(204).send();
});

router.post("/templates/:id/duplicate", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [original] = await db.select().from(templatesTable)
    .where(and(eq(templatesTable.id, id), eq(templatesTable.userId, req.userId!))).limit(1);
  if (!original) { res.status(404).json({ error: "Not found" }); return; }
  const [copy] = await db.insert(templatesTable).values({
    userId: req.userId!, name: `${original.name} (Copy)`,
    subject: original.subject, bodyType: original.bodyType,
    body: original.body, plainText: original.plainText,
  }).returning();
  res.status(201).json(copy);
});

router.post("/templates/:id/preview", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [template] = await db.select().from(templatesTable)
    .where(and(eq(templatesTable.id, id), eq(templatesTable.userId, req.userId!))).limit(1);
  if (!template) { res.status(404).json({ error: "Not found" }); return; }
  const sampleData = req.body.sampleData || {};
  const { body, subject } = renderTemplate(template.body, template.subject, sampleData);
  res.json({ subject, body });
});

export default router;
