import Link from "next/link";
import { db } from "@/lib/db";
import { clinicToday, clinicDayBounds, formatClinicTime } from "@/lib/time";

export default async function DashboardHome() {
  const [patients, doctors, services, totalAppt, appointments] = await Promise.all([
    db.patient.count(), db.doctor.count(), db.service.count(), db.appointment.count(),
    db.appointment.findMany({ orderBy: { dateTime: "asc" }, include: { patient: true, doctor: true, service: true } }),
  ]);
  const days:{label:string;count:number}[]=[];
  const todayString = await clinicToday();
  const todayCursor = new Date(`${todayString}T00:00:00.000Z`);
  for(let i=6;i>=0;i--){const d=new Date(todayCursor);d.setUTCDate(d.getUTCDate()-i);const day=d.toISOString().slice(0,10);const bounds=await clinicDayBounds(day);days.push({label:new Date(`${day}T12:00:00.000Z`).toLocaleDateString("ar",{weekday:"short",timeZone:"UTC"}),count:appointments.filter(a=>a.dateTime>=bounds.start&&a.dateTime<bounds.end).length});}
  const maxCount=Math.max(...days.map(d=>d.count),1);
  const confirmed=appointments.filter(a=>a.status==="confirmed").length;
  const cancelled=appointments.filter(a=>a.status==="cancelled").length;
  const done=appointments.filter(a=>a.status==="done").length;
  const channels=["chatbot","telegram","whatsapp","dashboard"].map(c=>({c,n:appointments.filter(a=>a.channel===c).length}));
  const todayBounds = await clinicDayBounds(todayString);
  const todayAppts=appointments.filter(a=>a.dateTime>=todayBounds.start&&a.dateTime<todayBounds.end&&a.status==="confirmed");
  const todayRows = await Promise.all(todayAppts.map(async (a) => ({ ...a, displayTime: await formatClinicTime(a.dateTime) })));
  const stats=[{label:"إجمالي المرضى",value:patients,icon:"♙",hint:"ملف مريض"},{label:"الأطباء",value:doctors,icon:"✚",hint:"ضمن الفريق الطبي"},{label:"الخدمات",value:services,icon:"◇",hint:"خدمة متاحة"},{label:"كل الحجوزات",value:totalAppt,icon:"▦",hint:"من جميع القنوات"}];
  return <div>
    <div className="page-intro"><div><h1>مرحباً بك في لوحة التحكم</h1><p>إليك نظرة سريعة على أداء العيادة ومواعيدها.</p></div><Link href="/dashboard/appointments" className="btn">＋ حجز موعد جديد</Link></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">{stats.map(s=><div key={s.label} className="card stat-card"><div className="flex items-center justify-between"><span className="stat-label">{s.label}</span><span className="stat-icon">{s.icon}</span></div><div className="stat-value">{s.value}</div><div className="stat-label">{s.hint}</div></div>)}</div>
    <div className="grid lg:grid-cols-2 gap-5 mb-7">
      <section className="card"><div className="section-heading" style={{marginTop:0}}><h2>نشاط الحجوزات</h2><span className="text-xs text-gray-400">آخر 7 أيام</span></div>
        <div className="flex items-end justify-between gap-3 h-48 pt-4">{days.map((d,i)=><div key={i} className="flex flex-col items-center gap-2 flex-1 h-full justify-end"><span className="text-xs font-bold" style={{color:"#167d78"}}>{d.count}</span><div className="w-full rounded-t-lg" style={{height:`${(d.count/maxCount)*76}%`,minHeight:d.count?8:3,background:"linear-gradient(180deg,#2c9b8e,#167d78)"}}/><span className="text-xs text-gray-400">{d.label}</span></div>)}</div>
      </section>
      <section className="card"><div className="section-heading" style={{marginTop:0}}><h2>ملخص الحجوزات</h2><span className="text-xs text-gray-400">حسب الحالة</span></div>
        <div className="space-y-4 mb-7">{[["مؤكدة",confirmed,"#27977e"],["مكتملة",done,"#5b91bd"],["ملغاة",cancelled,"#d47d7d"]].map(([label,n,color])=><div key={String(label)}><div className="flex justify-between text-xs mb-2"><span>{label}</span><b>{n}</b></div><div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{width:`${totalAppt?Number(n)/totalAppt*100:0}%`,background:String(color)}}/></div></div>)}</div>
        <div className="grid grid-cols-4 gap-2 text-center">{channels.map(({c,n})=><div key={c} className="rounded-xl p-2" style={{background:"#f5f9f7"}}><b className="block text-lg" style={{color:"#167d78"}}>{n}</b><span className="text-[9px] text-gray-500">{{chatbot:"الموقع",telegram:"تلغرام",whatsapp:"واتساب",dashboard:"يدوي"}[c as "chatbot" | "telegram" | "whatsapp" | "dashboard"]}</span></div>)}</div>
      </section>
    </div>
    <div className="section-heading"><div><h2>مواعيد اليوم</h2><p className="text-xs text-gray-400 mt-1">لديك {todayAppts.length} موعد مؤكد اليوم</p></div><Link href="/dashboard/appointments" className="text-xs font-bold" style={{color:"#167d78"}}>عرض كل المواعيد ←</Link></div>
    <div className="card overflow-x-auto !p-0"><table className="w-full text-right text-sm"><thead><tr><th>#</th><th>المريض</th><th>الطبيب</th><th>الخدمة</th><th>الوقت</th><th>مصدر الحجز</th></tr></thead><tbody>
      {todayAppts.length===0&&<tr><td colSpan={6} className="text-center py-10 text-gray-400">لا توجد مواعيد مؤكدة اليوم.</td></tr>}
      {todayRows.map(a=><tr key={a.id}><td>#{a.id}</td><td className="font-bold">{a.patient.name}</td><td>د. {a.doctor.name}</td><td>{a.service.name}</td><td className="font-bold">{a.displayTime}</td><td><span className="rounded-full px-3 py-1 text-xs" style={{background:"#eaf5f1",color:"#28796e"}}>{{chatbot:"الموقع",telegram:"تلغرام",whatsapp:"واتساب",dashboard:"يدوي"}[a.channel as "chatbot" | "telegram" | "whatsapp" | "dashboard"]??a.channel}</span></td></tr>)}
    </tbody></table></div>
  </div>;
}