"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const mainLinks = [
  { href: "/dashboard", label: "الرئيسية", icon: "⌂" },
  { href: "/dashboard/appointments", label: "المواعيد", icon: "▦" },
  { href: "/dashboard/patients", label: "المرضى", icon: "♙" },
  { href: "/dashboard/dental-chart", label: "مخطط الأسنان", icon: "▤" },
  { href: "/dashboard/doctors", label: "الأطباء", icon: "✚" },
  { href: "/dashboard/services", label: "الخدمات", icon: "◇" },
  { href: "/dashboard/slots", label: "الأوقات", icon: "◷" },
];
const adminLinks = [
  { href: "/dashboard/settings", label: "الإعدادات", icon: "⚙" },
  { href: "/dashboard/team", label: "الفريق", icon: "♧" },
  { href: "/dashboard/audit", label: "سجل العمليات", icon: "≡" },
];
export default function DashboardNav({ clinicName = "الشفاء", role = "receptionist", logoPath = "" }: { clinicName?: string; role?: string; logoPath?: string }) {
  const pathname = usePathname();
  const visibleAdminLinks = adminLinks.filter((item) => item.href === "/dashboard/team" ? role === "owner" : role === "owner" || role === "admin");
  const renderLink = (item: (typeof mainLinks)[number] | (typeof adminLinks)[number]) => {
    const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
    return <Link key={item.href} href={item.href} className={`side-link ${active ? "active" : ""}`}><span className="nav-icon">{item.icon}</span><span>{item.label}</span>{active && <i />}</Link>;
  };
  return <>
    <aside className="dashboard-sidebar">
      <Link href="/dashboard" className="brand-lockup">{logoPath ? <img className="brand-image" src={logoPath} alt="" /> : <span className="brand-mark">✚</span>}<span><b>{clinicName}</b><small>إدارة العيادة</small></span></Link>
      <div className="sidebar-caption">القائمة الرئيسية</div><nav className="sidebar-links">{mainLinks.map(renderLink)}</nav>
      <div className="sidebar-caption">الإدارة والإعدادات</div><nav className="sidebar-links">{visibleAdminLinks.map(renderLink)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-help"><span>؟</span><div><b>تحتاج مساعدة؟</b><small>نحن هنا لمساعدتك</small></div></div><Link href="/" className="site-return">↗ <span>العودة إلى الموقع</span></Link></div>
    </aside>
    <nav className="mobile-bottom-nav" aria-label="التنقل الرئيسي">{mainLinks.map((item) => { const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} className={active ? "mobile-nav-item active" : "mobile-nav-item"}><span>{item.icon}</span><small>{item.label}</small></Link>; })}</nav>
  </>;
}
