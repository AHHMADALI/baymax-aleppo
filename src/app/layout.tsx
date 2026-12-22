import "./globals.css";
import ChatWidget from "@/components/ChatWidget";
export const metadata = { title: "عيادة الشفاء — حجز المواعيد" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-gray-50">
        {children}
        <ChatWidget />
      </body>
    </html>
  );
}
