import Link from "next/link";
import { createHash } from "crypto";
import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { appointments, doctors, services, slots } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { formatDamascusDateTime } from "@/lib/time";
import { notifyOwner } from "@/lib/clinic";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import BottomNav from "@/components/BottomNav";

export const dynamic = "force-dynamic";

async function findByToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await db
    .select({ appointment: appointments, doctor: doctors, service: services })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(eq(appointments.cancelTokenHash, hash));
  return row ?? null;
}

async function cancelByToken(token: string) {
  "use server";
  await ensureDb();
  const row = await findByToken(token);
  if (row && row.appointment.status === "confirmed" && row.appointment.dateTime.getTime() > Date.now()) {
    await db.update(appointments).set({ status: "cancelled" })
      .where(eq(appointments.id, row.appointment.id));
    if (row.appointment.slotId)
      await db.update(slots).set({ booked: false }).where(eq(slots.id, row.appointment.slotId));
    await notifyOwner("cancel", `ألغى المريض حجزه #${row.appointment.id} عبر الرابط الخاص`, row.appointment.id);
    revalidatePath("/dashboard/appointments");
  }
  redirect(`/cancel/${token}?done=1`);
}

export default async function CancelPage({
  params, searchParams,
}: {
  params: { token: string };
  searchParams: { done?: string };
}) {
  await ensureDb();
  const row = await findByToken(params.token);
  return (
    <main className="max-w-lg mx-auto px-4 py-10 pb-32 md:pb-12">
      <div className="card space-y-4 text-center">
        <h1 className="text-2xl font-bold">إدارة حجزك</h1>
        {!row && <p className="text-red-600 font-semibold">الرابط غير صالح أو منتهٍ.</p>}
        {row && (
          <>
            <p>د. {row.doctor.name} — {row.service.name}</p>
            <p className="font-bold">{formatDamascusDateTime(row.appointment.dateTime)}</p>
            {row.appointment.status === "cancelled" && (
              <p className="text-red-600 font-bold">هذا الحجز ملغى.</p>
            )}
            {row.appointment.status !== "cancelled" && row.appointment.dateTime.getTime() <= Date.now() && (
              <p className="text-gray-500 font-bold">فات وقت هذا الموعد.</p>
            )}
            {row.appointment.status === "confirmed" && row.appointment.dateTime.getTime() > Date.now() && (
              <>
                <form action={cancelByToken.bind(null, params.token)}>
                  <button className="btn !bg-red-600 w-full min-h-[44px]">إلغاء الحجز</button>
                </form>
                <Link href="/book" className="btn block w-full min-h-[44px] leading-[44px]">
                  تأجيل: احجز وقتاً آخر ثم ألغِ هذا
                </Link>
              </>
            )}
          </>
        )}
        <Link href="/" className="text-teal-700 font-semibold block">العودة للرئيسية</Link>
      </div>
      <BottomNav variant="public" />
    </main>
  );
}
