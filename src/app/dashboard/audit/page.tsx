import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
export default async function AuditPage() {
  await requireUser(["owner", "admin"]);
  const logs = await db.auditLog.findMany({ take: 100, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true, email: true } } } });
  return <div><div className="page-intro"><div><h1>سجل العمليات</h1><p>آخر 100 عملية إدارية مسجلة في النظام.</p></div></div><div className="card overflow-x-auto"><table className="w-full text-right text-sm"><thead><tr><th>المستخدم</th><th>العملية</th><th>القسم</th><th>التفاصيل</th><th>التاريخ</th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{l.user?.name || "النظام"}</td><td>{l.action}</td><td>{l.entity}</td><td>{l.details || "—"}</td><td>{l.createdAt.toLocaleString("ar")}</td></tr>)}{!logs.length&&<tr><td colSpan={5}>لا توجد عمليات مسجلة بعد.</td></tr>}</tbody></table></div></div>;
}
