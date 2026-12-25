import { db } from "@/lib/db";
import ChatWidget from "@/components/ChatWidget";
import TurquoiseLanding from "@/components/TurquoiseLanding";
import "./turquoise.css";

// Public landing: turquoise design wired to live clinic data.
// Live clinic data (doctors/services/settings) — never prerender at build time.
export const dynamic = "force-dynamic";

export default async function Landing() {
  const [doctors, services, count, settings, workingHours] = await Promise.all([
    db.doctor.findMany({ orderBy: { id: "asc" } }),
    db.service.findMany({ orderBy: { id: "asc" } }),
    db.appointment.count(),
    db.clinicSettings.findUnique({ where: { id: 1 } }),
    db.workingHour.findMany({ orderBy: { weekday: "asc" } }),
  ]);
  return (
    <main>
      <TurquoiseLanding
        clinicName={process.env.NEXT_PUBLIC_CLINIC_NAME || settings?.clinicName || "عيادة الفيروز"}
        tagline={process.env.NEXT_PUBLIC_CLINIC_TAGLINE || settings?.tagline || "لطب وتجميل الأسنان"}
        phone={settings?.phone || ""}
        address={settings?.address || ""}
        mapUrl={settings?.mapUrl || ""}
        doctors={doctors.map((d: any) => ({ id: d.id, name: d.name, specialty: d.specialty, imageUrl: d.imageUrl ?? null }))}
        services={services.map((s: any) => ({ id: s.id, name: s.name, durationMin: s.durationMin, price: s.price }))}
        hours={workingHours.map((h: any) => ({ weekday: h.weekday, isOpen: h.isOpen, startTime: h.startTime, endTime: h.endTime }))}
        appointmentCount={count}
      />
      <ChatWidget />
    </main>
  );
}
