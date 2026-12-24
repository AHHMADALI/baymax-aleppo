/** Create/reset the owner account from ADMIN_EMAIL / ADMIN_PASSWORD env vars. */
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";

const db = createClient({ url: process.env.DATABASE_URL || "file:./dev.db" });
const name = process.env.ADMIN_NAME || "مالك العيادة";
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12)
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters) in the environment.");
const now = new Date().toISOString();
await db.execute({
  sql: `INSERT INTO "User" ("name","email","passwordHash","role","active","createdAt","updatedAt") VALUES (?,?,?,?,1,?,?)
        ON CONFLICT("email") DO UPDATE SET "name"=excluded."name", "passwordHash"=excluded."passwordHash", "role"='owner', "active"=1, "updatedAt"=excluded."updatedAt"`,
  args: [name, email, await bcrypt.hash(password, 12), "owner", now, now],
});
console.log(`Owner account ready: ${email}`);
