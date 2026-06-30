import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { emailAccountsTable } from "./emailAccounts";
import { contactListsTable } from "./contacts";
import { templatesTable } from "./templates";

export const campaignsTable = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  userId: serial("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  status: text("status").notNull().default("draft"),
  emailAccountId: integer("email_account_id").notNull().references(() => emailAccountsTable.id),
  listId: integer("list_id").notNull().references(() => contactListsTable.id),
  templateId: integer("template_id").notNull().references(() => templatesTable.id),
  subject: text("subject").notNull(),
  scheduledAt: timestamp("scheduled_at"),
  timezone: text("timezone").default("UTC"),
  delaySeconds: integer("delay_seconds").notNull().default(60),
  randomDelayMin: integer("random_delay_min"),
  randomDelayMax: integer("random_delay_max"),
  maxPerHour: integer("max_per_hour").notNull().default(50),
  maxPerDay: integer("max_per_day").notNull().default(500),
  trackOpens: boolean("track_opens").notNull().default(true),
  trackClicks: boolean("track_clicks").notNull().default(true),
  totalContacts: integer("total_contacts").notNull().default(0),
  sentCount: integer("sent_count").notNull().default(0),
  deliveredCount: integer("delivered_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  openCount: integer("open_count").notNull().default(0),
  clickCount: integer("click_count").notNull().default(0),
  bounceCount: integer("bounce_count").notNull().default(0),
  spamCount: integer("spam_count").notNull().default(0),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sendingLogsTable = pgTable("sending_logs", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaignsTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id"),
  recipientEmail: text("recipient_email").notNull(),
  senderEmail: text("sender_email").notNull(),
  status: text("status").notNull().default("pending"),
  smtpResponse: text("smtp_response"),
  retries: integer("retries").notNull().default(0),
  errorMessage: text("error_message"),
  sentAt: timestamp("sent_at"),
  trackingId: text("tracking_id").unique(),
  openedAt: timestamp("opened_at"),
  clickedAt: timestamp("clicked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertCampaignSchema = createInsertSchema(campaignsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSendingLogSchema = createInsertSchema(sendingLogsTable).omit({ id: true, createdAt: true });
export type InsertCampaign = z.infer<typeof insertCampaignSchema>;
export type Campaign = typeof campaignsTable.$inferSelect;
export type SendingLog = typeof sendingLogsTable.$inferSelect;
