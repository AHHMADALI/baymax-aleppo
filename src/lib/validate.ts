/* تحقق مركزي من كل المدخلات — كل خطأ يرجع برسالة عربية مفهومة */

import { damascusToUtc } from "./time";

export class ValidationError extends Error {}

const CONTROL = /[\u0000-\u001F\u007F]/;

/** تنظيف نص: قصّ المسافات وتوحيدها ورفض رموز التحكم */
export function cleanText(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== "string") throw new ValidationError(`${field}: قيمة غير صالحة.`);
  const v = value.replace(/\s+/g, " ").trim();
  if (CONTROL.test(v)) throw new ValidationError(`${field}: يحتوي رموزاً غير مسموحة.`);
  if (v.length < min) throw new ValidationError(`${field}: قصير جداً (الحد الأدنى ${min} أحرف).`);
  if (v.length > max) throw new ValidationError(`${field}: طويل جداً (الحد الأقصى ${max} حرفاً).`);
  return v;
}

/** اسم شخص/خدمة: أحرف عربية أو لاتينية وأرقام ومسافات وشرطة فقط */
export function validateName(value: unknown, field = "الاسم"): string {
  const v = cleanText(value, field, 2, 80);
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'-]*$/u.test(v))
    throw new ValidationError(`${field}: استخدم أحرفاً فقط دون رموز خاصة.`);
  return v;
}

/** ملاحظات حرة اختيارية بحد أقصى */
export function validateNotes(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new ValidationError("الملاحظات: قيمة غير صالحة.");
  const v = value.trim();
  if (!v) return null;
  if (v.length > 500) throw new ValidationError("الملاحظات: الحد الأقصى 500 حرف.");
  if (CONTROL.test(v.replace(/[\n\r\t]/g, "")))
    throw new ValidationError("الملاحظات: تحتوي رموزاً غير مسموحة.");
  return v;
}

export const SYRIAN_PHONE_MSG =
  "رقم الهاتف يجب أن يكون سورياً بصيغة 09xxxxxxxx (10 أرقام) أو +9639xxxxxxxx.";

/**
 * رقم سوري فقط: 09xxxxxxxx أو +9639xxxxxxxx
 * يُطبَّع دائماً إلى +9639xxxxxxxx حتى لا يتكرر الرقم بصيغتين.
 */
export function normalizeSyrianPhone(value: unknown): string {
  if (typeof value !== "string") throw new ValidationError(SYRIAN_PHONE_MSG);
  const v = value.replace(/[\s\-()]/g, "");
  const local = /^09(\d{8})$/.exec(v);
  if (local) return `+9639${local[1]}`;
  if (/^\+9639\d{8}$/.test(v)) return v;
  throw new ValidationError(SYRIAN_PHONE_MSG);
}

export function optionalSyrianPhone(value: unknown): string | null {
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  return normalizeSyrianPhone(value);
}

/** معرّف رقمي صحيح موجب */
export function parseId(value: unknown, field = "المعرّف"): number {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d{1,10}$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0 || n > 2_147_483_647)
    throw new ValidationError(`${field}: قيمة غير صالحة.`);
  return n;
}

export function parseIntInRange(value: unknown, field: string, min: number, max: number): number {
  const n = typeof value === "string" && /^-?\d{1,10}$/.test(value.trim()) ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isInteger(n) || n < min || n > max)
    throw new ValidationError(`${field}: يجب أن يكون عدداً صحيحاً بين ${min} و${max}.`);
  return n;
}

/** مبلغ بالليرة السورية: عدد صحيح غير سالب */
export function parseMoney(value: unknown, field = "المبلغ"): number {
  const n = typeof value === "string" && /^\d{1,12}$/.test(value.trim()) ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000_000_000)
    throw new ValidationError(`${field}: يجب أن يكون عدداً صحيحاً غير سالب بالليرة.`);
  return n;
}
export function parsePrice(value: unknown): number { return parseMoney(value, "السعر"); }
export function formatSYP(n: number): string {
  return `${Math.round(n).toLocaleString("en-US")} ل.س`;
}

/** تاريخ YYYY-MM-DD حقيقي (يرفض 2026-02-30) */
export function parseDate(value: unknown, field = "التاريخ"): { str: string; date: Date } {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim()))
    throw new ValidationError(`${field}: الصيغة الصحيحة YYYY-MM-DD.`);
  const str = value.trim();
  const [y, m, d] = str.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d)
    throw new ValidationError(`${field}: تاريخ غير موجود.`);
  return { str, date };
}

/** وقت HH:mm */
export function parseTime(value: unknown, field = "الوقت"): { str: string; h: number; m: number } {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()))
    throw new ValidationError(`${field}: الصيغة الصحيحة HH:mm.`);
  const str = value.trim();
  const [h, m] = str.split(":").map(Number);
  return { str, h, m };
}

/** موعد مستقبلي ضمن سنة */
export function parseFutureDateTime(dateValue: unknown, timeValue: unknown): Date {
  const { str: dateStr } = parseDate(dateValue, "تاريخ الموعد");
  const { str: timeStr } = parseTime(timeValue, "وقت الموعد");
  const dt = damascusToUtc(dateStr, timeStr);
  const now = new Date();
  if (dt.getTime() <= now.getTime())
    throw new ValidationError("لا يمكن الحجز في وقت مضى. اختر موعداً قادماً.");
  if (dt.getTime() > now.getTime() + 366 * 24 * 3600 * 1000)
    throw new ValidationError("لا يمكن الحجز لأكثر من سنة قادمة.");
  return dt;
}

/** هروب رموز LIKE حتى لا يتحول البحث لأنماط */
export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`).slice(0, 100);
}

/** مقارنة ثابتة الزمن لسرّين (Node) */
export function timingSafeEqualStr(a: string, b: string): boolean {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash, timingSafeEqual } = require("crypto") as typeof import("crypto");
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
