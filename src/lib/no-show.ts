import { db } from "./db";
import { appointments } from "./schema";
import { and, eq, lt } from "drizzle-orm";

/**
 * تحديث كسول: أي موعد مؤكد فات وقته الحقيقي (المخزّن كلحظة UTC
 * محسوبة من توقيت دمشق) ولم يُعلَّم حاضراً يصبح «عدم الحضور».
 * الملغاة والمكتملة لا تُمس.
 */
export async function markNoShows(): Promise<void> {
  await db.update(appointments).set({ status: "no-show" })
    .where(and(eq(appointments.status, "confirmed"), lt(appointments.dateTime, new Date())));
}
