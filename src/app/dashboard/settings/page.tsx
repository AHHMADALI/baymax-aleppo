import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { saveClinicSettings, saveWorkingHours } from "./actions";
export default async function SettingsPage() {
  await requireUser(["owner", "admin"]);
  const s = await db.clinicSettings.findUnique({ where: { id: 1 } });
  const hours = await db.workingHour.findMany({ orderBy: { weekday: "asc" } });
  const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  return <div><div className="page-intro"><div><h1>إعدادات العيادة</h1><p>بيانات وهوية هذه النسخة المستقلة من النظام.</p></div></div>
    <form action={saveClinicSettings} className="card settings-form"><label>رقم الهاتف<input className="input" name="phone" defaultValue={s?.phone || ""} /></label><label>العنوان<input className="input" name="address" defaultValue={s?.address || ""} /></label><label>رابط الموقع على الخريطة<input className="input" name="mapUrl" type="url" defaultValue={s?.mapUrl || ""} /></label><label>المنطقة الزمنية<input className="input" name="timezone" defaultValue={s?.timezone || "Asia/Damascus"} /></label><button className="btn" type="submit">حفظ الإعدادات</button></form>
    <form action={saveWorkingHours} className="card settings-hours"><h2>أوقات الدوام الأسبوعية</h2>{days.map((day, i) => { const h = hours.find(x => x.weekday === i); return <div className="working-hour-row" key={i}><b>{day}</b><label className="hour-toggle"><input type="checkbox" name={`open-${i}`} defaultChecked={h?.isOpen ?? (i > 0 && i < 6)} /> مفتوح</label><label>من<input className="input" type="time" name={`start-${i}`} defaultValue={h?.startTime || "09:00"} /></label><label>إلى<input className="input" type="time" name={`end-${i}`} defaultValue={h?.endTime || "17:00"} /></label></div>; })}<button className="btn" type="submit">حفظ أوقات الدوام</button></form>
  </div>;
}
