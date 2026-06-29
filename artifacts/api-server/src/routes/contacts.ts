import { Router } from "express";
import { eq, and, ilike, sql, inArray } from "drizzle-orm";
import { db, contactListsTable, contactsTable, contactListMembersTable } from "@workspace/db";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

const router = Router();
router.use(authenticate);

async function getContactWithLists(contactId: number, userId: number) {
  const [contact] = await db.select().from(contactsTable)
    .where(and(eq(contactsTable.id, contactId), eq(contactsTable.userId, userId))).limit(1);
  if (!contact) return null;
  const members = await db.select({ listId: contactListMembersTable.listId })
    .from(contactListMembersTable).where(eq(contactListMembersTable.contactId, contactId));
  return { ...contact, listIds: members.map(m => m.listId) };
}

// Lists
router.get("/lists", async (req: AuthRequest, res) => {
  const lists = await db.select().from(contactListsTable).where(eq(contactListsTable.userId, req.userId!));
  const withCounts = await Promise.all(lists.map(async l => {
    const [{ cnt }] = await db.select({ cnt: sql<number>`count(*)` })
      .from(contactListMembersTable).where(eq(contactListMembersTable.listId, l.id));
    return { ...l, contactCount: Number(cnt) || 0 };
  }));
  res.json(withCounts);
});

router.post("/lists", async (req: AuthRequest, res) => {
  const { name, description } = req.body;
  if (!name) { res.status(400).json({ error: "Name required" }); return; }
  const [list] = await db.insert(contactListsTable).values({ userId: req.userId!, name, description }).returning();
  res.status(201).json({ ...list, contactCount: 0 });
});

router.get("/lists/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [list] = await db.select().from(contactListsTable)
    .where(and(eq(contactListsTable.id, id), eq(contactListsTable.userId, req.userId!))).limit(1);
  if (!list) { res.status(404).json({ error: "Not found" }); return; }
  const [{ cnt }] = await db.select({ cnt: sql<number>`count(*)` })
    .from(contactListMembersTable).where(eq(contactListMembersTable.listId, id));
  res.json({ ...list, contactCount: Number(cnt) || 0 });
});

router.patch("/lists/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const [existing] = await db.select().from(contactListsTable)
    .where(and(eq(contactListsTable.id, id), eq(contactListsTable.userId, req.userId!))).limit(1);
  if (!existing) { res.status(404).json({ error: "Not found" }); return; }
  const [updated] = await db.update(contactListsTable).set({ ...req.body, updatedAt: new Date() })
    .where(eq(contactListsTable.id, id)).returning();
  const [{ cnt }] = await db.select({ cnt: sql<number>`count(*)` })
    .from(contactListMembersTable).where(eq(contactListMembersTable.listId, id));
  res.json({ ...updated, contactCount: Number(cnt) || 0 });
});

router.delete("/lists/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(contactListsTable).where(and(eq(contactListsTable.id, id), eq(contactListsTable.userId, req.userId!)));
  res.status(204).send();
});

// Contacts
router.get("/contacts", async (req: AuthRequest, res) => {
  const { listId, search, tag, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
  const offset = (pageNum - 1) * limitNum;

  let whereClause = eq(contactsTable.userId, req.userId!);
  if (search) {
    whereClause = and(whereClause, ilike(contactsTable.email, `%${search}%`)) as typeof whereClause;
  }

  if (listId) {
    const memberIds = await db.select({ contactId: contactListMembersTable.contactId })
      .from(contactListMembersTable).where(eq(contactListMembersTable.listId, parseInt(listId)));
    const ids = memberIds.map(m => m.contactId);
    if (ids.length === 0) {
      res.json({ contacts: [], total: 0, page: pageNum, limit: limitNum });
      return;
    }
    whereClause = and(whereClause, inArray(contactsTable.id, ids)) as typeof whereClause;
  }

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(contactsTable).where(whereClause);
  const contacts = await db.select().from(contactsTable).where(whereClause)
    .orderBy(sql`created_at desc`).limit(limitNum).offset(offset);

  const withLists = await Promise.all(contacts.map(async c => {
    const members = await db.select({ listId: contactListMembersTable.listId })
      .from(contactListMembersTable).where(eq(contactListMembersTable.contactId, c.id));
    return { ...c, listIds: members.map(m => m.listId) };
  }));

  res.json({ contacts: withLists, total: Number(total), page: pageNum, limit: limitNum });
});

router.post("/contacts", async (req: AuthRequest, res) => {
  const { listIds, ...contactData } = req.body;
  if (!contactData.email) { res.status(400).json({ error: "Email required" }); return; }
  const [contact] = await db.insert(contactsTable).values({ userId: req.userId!, ...contactData }).returning();
  if (listIds?.length) {
    await db.insert(contactListMembersTable).values(listIds.map((lid: number) => ({ listId: lid, contactId: contact.id })));
  }
  res.status(201).json({ ...contact, listIds: listIds || [] });
});

router.get("/contacts/:id", async (req: AuthRequest, res) => {
  const contact = await getContactWithLists(parseInt(String(req.params.id)), req.userId!);
  if (!contact) { res.status(404).json({ error: "Not found" }); return; }
  res.json(contact);
});

router.patch("/contacts/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  const { listIds, ...updates } = req.body;
  const [existing] = await db.select().from(contactsTable)
    .where(and(eq(contactsTable.id, id), eq(contactsTable.userId, req.userId!))).limit(1);
  if (!existing) { res.status(404).json({ error: "Not found" }); return; }
  await db.update(contactsTable).set({ ...updates, updatedAt: new Date() }).where(eq(contactsTable.id, id));
  if (listIds !== undefined) {
    await db.delete(contactListMembersTable).where(eq(contactListMembersTable.contactId, id));
    if (listIds.length) {
      await db.insert(contactListMembersTable).values(listIds.map((lid: number) => ({ listId: lid, contactId: id })));
    }
  }
  const contact = await getContactWithLists(id, req.userId!);
  res.json(contact);
});

router.delete("/contacts/:id", async (req: AuthRequest, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(contactsTable).where(and(eq(contactsTable.id, id), eq(contactsTable.userId, req.userId!)));
  res.status(204).send();
});

router.post("/contacts/import", async (req: AuthRequest, res) => {
  const { csvData, listId, skipDuplicates = true } = req.body;
  if (!csvData || !listId) { res.status(400).json({ error: "csvData and listId required" }); return; }

  const lines = csvData.split("\n").filter((l: string) => l.trim());
  if (lines.length < 2) { res.json({ imported: 0, skipped: 0, failed: 0, errors: ["No data rows"] }); return; }

  const headers = lines[0].split(",").map((h: string) => h.trim().toLowerCase().replace(/\s+/g, ""));
  const emailIdx = headers.findIndex((h: string) => h === "email");
  if (emailIdx === -1) { res.json({ imported: 0, skipped: 0, failed: 0, errors: ["CSV must have an email column"] }); return; }

  let imported = 0, skipped = 0, failed = 0;
  const errors: string[] = [];

  const fieldMap: Record<string, string> = {
    firstname: "firstName", lastname: "lastName", company: "company",
    website: "website", phone: "phone", city: "city", country: "country",
  };

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c: string) => c.trim().replace(/^"|"$/g, ""));
    const email = cols[emailIdx];
    if (!email || !email.includes("@")) { failed++; errors.push(`Row ${i}: invalid email`); continue; }

    const contactData: Record<string, string> = { email };
    headers.forEach((h: string, idx: number) => {
      if (fieldMap[h]) contactData[fieldMap[h]] = cols[idx] || "";
    });

    try {
      const [existing] = await db.select().from(contactsTable)
        .where(and(eq(contactsTable.userId, req.userId!), eq(contactsTable.email, email))).limit(1);
      if (existing && skipDuplicates) { skipped++; continue; }

      const [contact] = await db.insert(contactsTable).values({ userId: req.userId!, email, ...contactData } as typeof contactsTable.$inferInsert).returning();
      await db.insert(contactListMembersTable).values({ listId: parseInt(listId), contactId: contact.id });
      imported++;
    } catch {
      failed++;
      errors.push(`Row ${i}: ${email} could not be imported`);
    }
  }

  res.json({ imported, skipped, failed, errors });
});

export default router;
