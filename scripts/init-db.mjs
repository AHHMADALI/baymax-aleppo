// إنشاء الجداول في قاعدة SQLite المحلية (أو Turso إذا DATABASE_URL بعيد)
import { createClient } from "@libsql/client";
import { readFileSync } from "node:fs";

const url = (process.env.DATABASE_URL || "file:./dev.db").replace("file:./", process.env.NODE_ENV === "production" ? "file:/tmp/" : "file:./");
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
const sql = readFileSync(new URL("../drizzle/0000_init.sql", import.meta.url), "utf8");
for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
  await client.execute(stmt);
}
console.log("✅ انعملت الجداول في", url);
