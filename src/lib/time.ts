/* كل أوقات المواعيد بتوقيت دمشق مهما كان توقيت السيرفر */
export const CLINIC_TZ = "Asia/Damascus";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

/** تاريخ اليوم بدمشق YYYY-MM-DD */
export function damascusToday(now = new Date()): string {
  const p = Object.fromEntries(partsFmt.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** تحويل تاريخ+وقت جداري بدمشق إلى لحظة UTC حقيقية */
export function damascusToUtc(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  // تخمين أولي ثم تصحيح بإزاحة المنطقة الزمنية عند تلك اللحظة
  let utc = Date.UTC(y, m - 1, d, hh, mm, 0);
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(partsFmt.formatToParts(new Date(utc)).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day),
      Number(p.hour) % 24, Number(p.minute), Number(p.second));
    utc += Date.UTC(y, m - 1, d, hh, mm, 0) - asUtc;
  }
  return new Date(utc);
}

/** بداية/نهاية يوم بدمشق كلحظات UTC */
export function damascusDayRange(dateStr: string): { start: Date; end: Date } {
  return { start: damascusToUtc(dateStr, "00:00"), end: damascusToUtc(dateStr, "23:59") };
}

export function formatDamascusTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date);
}

export function formatDamascusDateTime(date: Date): string {
  return date.toLocaleString("ar-SY", { timeZone: CLINIC_TZ });
}
