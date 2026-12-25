import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { createStaff, setStaffActive, resetStaffPassword } from "./actions";
export default async function TeamPage() {
  await requireUser(["owner"]);
  const users = await db.user.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true, role: true, active: true, createdAt: true } });
  const labels: Record<string,string> = { owner: "مالك النظام", admin: "مدير", receptionist: "استقبال", doctor: "طبيب" };
  return <div><div className="page-intro"><div><h1>إدارة الفريق</h1><p>إنشاء حسابات الموظفين وتحديد صلاحياتهم.</p></div></div>
    <form action={createStaff} className="card staff-form"><h2>إضافة مستخدم جديد</h2><div className="staff-fields"><label>الاسم<input className="input" name="name" required /></label><label>البريد الإلكتروني<input className="input" type="email" name="email" required /></label><label>كلمة مرور مؤقتة (12 محرفاً على الأقل)<input className="input" type="password" name="password" minLength={12} required /></label><label>الدور<select className="input" name="role"><option value="receptionist">موظف استقبال</option><option value="admin">مدير</option><option value="doctor">طبيب</option></select></label></div><button className="btn" type="submit">إنشاء الحساب</button></form>
    <section className="card staff-list"><h2>المستخدمون الحاليون</h2>{users.map(u=><div className="staff-row" key={u.id}><div><b>{u.name}</b><small>{u.email} · {labels[u.role] || u.role}</small></div><div className="staff-actions"><span className={u.active ? "staff-active" : "staff-disabled"}>{u.active ? "نشط" : "معطل"}</span>{u.role !== "owner" && <><form action={setStaffActive.bind(null, u.id, !u.active)}><button className="staff-toggle" type="submit">{u.active ? "تعطيل" : "تفعيل"}</button></form><details><summary>إعادة تعيين كلمة المرور</summary><form action={resetStaffPassword.bind(null, u.id)}><input className="input" type="password" name="password" minLength={12} maxLength={200} placeholder="كلمة مرور جديدة" required /><button className="staff-toggle" type="submit">حفظ وإبطال الجلسات</button></form></details></>}</div></div>)}</section>
  </div>;
}
