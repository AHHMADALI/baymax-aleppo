"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; icon: React.ReactNode };

const I = {
  home: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>),
  calendar: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>),
  users: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 5.5a3.5 3.5 0 0 1 0 6M18.5 15.3c1.6.7 2.7 2.2 3 4.7" /></svg>),
  chart: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>),
  clock: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>),
  book: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><path d="M12 21s-7-4.6-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.4 12 21 12 21Z" /></svg>),
  wait: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6"><path d="M6 3h12M6 21h12M8 3c0 5 8 5 8 9s-8 4-8 9" /></svg>),
};

const DASH_ITEMS: Item[] = [
  { href: "/dashboard", label: "الرئيسية", icon: I.home },
  { href: "/dashboard/appointments", label: "المواعيد", icon: I.calendar },
  { href: "/dashboard/patients", label: "المرضى", icon: I.users },
  { href: "/dashboard/reports", label: "التقارير", icon: I.chart },
  { href: "/dashboard/slots", label: "الأوقات", icon: I.clock },
];
const PUBLIC_ITEMS: Item[] = [
  { href: "/", label: "الرئيسية", icon: I.home },
  { href: "/book", label: "الحجز", icon: I.book },
  { href: "/book#waitlist", label: "الانتظار", icon: I.wait },
  { href: "/dashboard", label: "الداش بورد", icon: I.chart },
];

/** ناف بار سفلية عائمة للهاتف فقط، الزر النشط بتوهج سماوي */
export default function BottomNav({ variant }: { variant: "dashboard" | "public" }) {
  const pathname = usePathname() ?? "";
  const items = variant === "dashboard" ? DASH_ITEMS : PUBLIC_ITEMS;
  const isActive = (href: string) => {
    const path = href.split("#")[0];
    if (path === "/" || path === "/dashboard") return pathname === path;
    return pathname === path || pathname.startsWith(path + "/");
  };
  return (
    <nav aria-label="التنقل السفلي"
      className="md:hidden fixed inset-x-3 z-50 rounded-full bg-gray-200/80 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.25)] border border-white/50 px-2 py-2"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
      <ul className="flex items-stretch justify-around">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href + item.label} className="flex-1">
              <Link href={item.href}
                className={`flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-semibold transition min-h-[52px] justify-center ${
                  active
                    ? "bg-sky-400 text-white shadow-[0_0_18px_rgba(56,189,248,0.9)]"
                    : "text-gray-700"}`}>
                {item.icon}
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
