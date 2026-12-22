import Link from "next/link";
import BottomNav from "@/components/BottomNav";

const links = [
  { href: "/dashboard", label: "الرئيسية", icon: "🏠" },
  { href: "/dashboard/appointments", label: "المواعيد", icon: "📅" },
  { href: "/dashboard/patients", label: "المرضى", icon: "🧑‍🤝‍🧑" },
  { href: "/dashboard/doctors", label: "الأطباء", icon: "👨‍⚕️" },
  { href: "/dashboard/services", label: "الخدمات", icon: "🩺" },
  { href: "/dashboard/slots", label: "الأوقات المتاحة", icon: "⚡" },
  { href: "/dashboard/waitlist", label: "قائمة الانتظار", icon: "⏳" },
  { href: "/dashboard/reports", label: "التقارير", icon: "📊" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex">
      <aside className="hidden md:block w-64 bg-teal-900 p-4 space-y-2 shrink-0">
        <h2 className="text-white text-xl font-bold px-4 py-4">🏥 عيادة الشفاء</h2>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="side-link">
            <span>{l.icon}</span> {l.label}
          </Link>
        ))}
        <Link href="/" className="side-link block mt-8 text-sm opacity-70">→ العودة للموقع</Link>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-8 pb-32 md:pb-8 overflow-x-hidden">{children}</main>
      <BottomNav variant="dashboard" />
    </div>
  );
}
