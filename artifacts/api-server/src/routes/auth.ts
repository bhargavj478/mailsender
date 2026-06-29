import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, refreshTokensTable, userSettingsTable } from "@workspace/db";
import {
  hashPassword,
  comparePassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  generateResetToken,
  REFRESH_EXPIRES_MS,
} from "../lib/auth";
import { authenticate, type AuthRequest } from "../middlewares/authenticate";

const router = Router();

router.post("/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    res.status(400).json({ error: "Name, email and password are required" });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }
  const existing = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing.length > 0) {
    res.status(400).json({ error: "Email already in use" });
    return;
  }
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(usersTable).values({ name, email, passwordHash }).returning();
  await db.insert(userSettingsTable).values({ userId: user.id });
  const accessToken = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_MS);
  await db.insert(refreshTokensTable).values({ userId: user.id, token: refreshToken, expiresAt });
  res.status(201).json({ accessToken, refreshToken, user: { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt } });
});

router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user || !(await comparePassword(password, user.passwordHash))) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const accessToken = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_MS);
  await db.insert(refreshTokensTable).values({ userId: user.id, token: refreshToken, expiresAt });
  res.json({ accessToken, refreshToken, user: { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt } });
});

router.post("/auth/refresh", async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    res.status(400).json({ error: "Refresh token required" });
    return;
  }
  let payload: { userId: number };
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    res.status(401).json({ error: "Invalid refresh token" });
    return;
  }
  const [stored] = await db.select().from(refreshTokensTable).where(eq(refreshTokensTable.token, refreshToken)).limit(1);
  if (!stored || stored.expiresAt < new Date()) {
    res.status(401).json({ error: "Refresh token expired" });
    return;
  }
  await db.delete(refreshTokensTable).where(eq(refreshTokensTable.id, stored.id));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, payload.userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const newAccessToken = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const newRefreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_MS);
  await db.insert(refreshTokensTable).values({ userId: user.id, token: newRefreshToken, expiresAt });
  res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken, user: { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt } });
});

router.post("/auth/logout", async (_req, res) => {
  res.status(204).send();
});

router.post("/auth/forgot-password", async (req, res) => {
  const { email } = req.body;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (user) {
    const token = generateResetToken();
    const expires = new Date(Date.now() + 3600000);
    await db.update(usersTable).set({ resetPasswordToken: token, resetPasswordExpires: expires }).where(eq(usersTable.id, user.id));
  }
  res.json({ message: "If that email exists, a reset link has been sent" });
});

router.post("/auth/reset-password", async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password || password.length < 8) {
    res.status(400).json({ error: "Valid token and password (min 8 chars) required" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.resetPasswordToken, token)).limit(1);
  if (!user || !user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
    res.status(400).json({ error: "Invalid or expired token" });
    return;
  }
  const passwordHash = await hashPassword(password);
  await db.update(usersTable).set({ passwordHash, resetPasswordToken: null, resetPasswordExpires: null }).where(eq(usersTable.id, user.id));
  res.json({ message: "Password reset successfully" });
});

router.get("/auth/me", authenticate, async (req: AuthRequest, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt });
});

export default router;
