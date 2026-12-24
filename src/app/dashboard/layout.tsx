import Link from "next/link";
import { redirect } from "next/navigation";
import DashboardNav from "@/components/DashboardNav";
import LogoutButton from "@/components/LogoutButton";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  const settings = await db.clinicSettings.findUnique({ where: { id: 1 } });
  const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME || settings?.clinicName || "عيادة الشفاء";
  return <div className="dashboard-shell"><DashboardNav clinicName={clinicName} role={user.role} logoPath={process.env.NEXT_PUBLIC_CLINIC_LOGO || ""} />
    <div className="dashboard-main"><header className="dashboard-topbar"><div><span className="topbar-eyebrow">مساحة الإدارة</span><strong>{clinicName}</strong></div>
      <div className="topbar-actions"><span className="online-indicator"><i /> النظام يعمل</span><Link href="/" className="topbar-site-link">عرض الموقع ↗</Link><span className="admin-avatar">{user.name.slice(0,1)}</span><span className="user-name">{user.name}</span><LogoutButton /></div>
    </header><main className="dashboard-content">{children}</main><footer className="dashboard-footer">© {new Date().getFullYear()} {clinicName}<span>نعتني بابتسامتك</span></footer></div>
  </div>;
}
