import "./globals.css";
import ChatWidget from "@/components/ChatWidget";
import { ensureDb } from "@/lib/ensure-db";
export const metadata = { title: "عيادة الشفاء — حجز المواعيد" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await ensureDb();
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-gray-50">
        {children}
        <ChatWidget />
      </body>
    </html>
  );
}

export const dynamic = "force-dynamic";
