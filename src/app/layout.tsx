import "./globals.css";
export const metadata = { title: "إدارة العيادة | Clinic OS", description: "نظام إدارة وحجز مواعيد عيادات الأسنان." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = process.env.NEXT_PUBLIC_BRAND_COLOR || "#167d78";
  const background = process.env.NEXT_PUBLIC_BACKGROUND_COLOR || "#f5f8f7";
  return <html lang="ar" dir="rtl"><body style={{ "--brand": brand, "--paper": background } as React.CSSProperties}>{children}</body></html>;
}
