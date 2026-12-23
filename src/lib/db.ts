import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// تهيئة كسولة: الاتصال بينعمل عند أول استخدام فعلي
export let sharedClient: ReturnType<typeof createClient> | undefined;
function createDb() {
  const url = process.env.NODE_ENV === "production" ? (process.env.DATABASE_URL || "file:./dev.db").replace("file:./", "file:/tmp/") : (process.env.DATABASE_URL || "file:./dev.db");
  sharedClient ??= createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  const client = sharedClient;
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;
let instance: Db | undefined;

export const db = new Proxy({} as Db, {
  get(_target, prop) {
    instance ??= createDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
export { schema };
