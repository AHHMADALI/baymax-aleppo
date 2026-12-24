import Link from "next/link";
import { db } from "@/lib/db";
import ChatWidget from "@/components/ChatWidget";

// Live clinic data (doctors/services/settings) — never prerender at build time.
export const dynamic = "force-dynamic";

export default async function Landing() {
  const [doctors, services, count, settings, workingHours] = await Promise.all([
    db.doctor.findMany({ include: { services: true } }),
    db.service.findMany({ orderBy: { id: "asc" } }),
    db.appointment.count(),
    db.clinicSettings.findUnique({ where: { id: 1 } }),
    db.workingHour.findMany({ orderBy: { weekday: "asc" } }),
  ]);
  const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME || settings?.clinicName || "عيادة الشفاء";
  const tagline = process.env.NEXT_PUBLIC_CLINIC_TAGLINE || settings?.tagline || "رعاية متكاملة لابتسامتك";
  const dayNames = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  return <main className="public-site">
    <nav className="public-nav">
      <Link href="/" className="public-brand">{process.env.NEXT_PUBLIC_CLINIC_LOGO ? <img className="brand-image" src={process.env.NEXT_PUBLIC_CLINIC_LOGO} alt="" /> : <span className="brand-mark">✚</span>}<span><b>{clinicName}</b><small>{tagline}</small></span></Link>
      <div className="public-links"><a href="#services">خدماتنا</a><a href="#doctors">الأطباء</a><a href="#hours">أوقات الدوام</a><a href="#location">موقعنا</a></div>
      <a href="#booking" className="public-nav-cta">احجز موعدك الآن ←</a>
    </nav>

    <section className="hero-section">
      <div className="hero-inner">
        <div className="hero-copy">
          <span className="hero-kicker"><i/> رعاية أسنان تهتم بتفاصيلك</span>
          <h1>ابتسامتك تستحق<br/><span>أفضل عناية.</span></h1>
          <p>نرافقك نحو ابتسامة صحية وواثقة من خلال خدمات طب الأسنان ورعاية متخصصة، مع تجربة حجز سهلة وسريعة تناسب وقتك.</p>
          <div className="hero-actions"><a className="btn" href="#booking">احجز موعدك <span>←</span></a><a className="btn-outline" href="#services">اكتشف خدماتنا</a></div>
          <div className="hero-meta"><div><b>{services.length}+</b>خدمات طبية</div><div><b>{doctors.length}+</b>أطباء مختصون</div><div><b>{count}+</b>حجز عبر النظام</div></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-circle"><div className="tooth-art">✧</div></div>
          <div className="float-note note-one"><b>رعاية باهتمام</b>كل ابتسامة مهمة</div>
          <div className="float-note note-two"><b>حجز أسهل</b>اختر الموعد المناسب</div>
        </div>
      </div>
    </section>

    <section id="services" className="public-section">
      <div className="section-kicker">خدماتنا الطبية</div><h2 className="section-title">عناية متكاملة لابتسامتك</h2>
      <p className="section-subtitle">نقدم مجموعة من خدمات طب الأسنان لتلبية احتياجاتك، ضمن تجربة مريحة تبدأ من الحجز وتنتهي بابتسامة أكثر صحة.</p>
      <div className="service-grid">{services.map((s,i)=><article className="service-card" key={s.id}>
        <div className="service-symbol">{["✧","◇","✚","◈","⌁","✦"][i%6]}</div>
        <h3>{s.name}</h3><p>مدة الجلسة: {s.durationMin} دقيقة{s.price>0?` · ${s.price} $`:""}</p>
      </article>)}</div>
      {services.length===0&&<p className="text-center text-gray-400">سيتم عرض الخدمات هنا قريباً.</p>}
    </section>

    <section id="doctors" className="info-band"><div className="public-section">
      <div className="section-kicker">فريقنا الطبي</div><h2 className="section-title">بين أيدٍ خبيرة</h2>
      <p className="section-subtitle">فريق من الأطباء يعمل لتقديم رعاية مهنية واهتمام شخصي بكل مراجع.</p>
      <div className="doctor-grid">{doctors.map(d=><article className="doctor-card" key={d.id}><div className="doctor-avatar">✚</div><div><h3>د. {d.name}</h3><p>{d.specialty}</p></div></article>)}</div>
      {doctors.length===0&&<p className="text-center text-gray-400">سيتم إضافة معلومات الأطباء قريباً.</p>}
    </div></section>

    <section className="info-band" id="hours"><div className="info-grid">
      <article className="info-card"><div className="section-kicker" style={{textAlign:"right"}}>نحن هنا لخدمتك</div><h3>أوقات الدوام</h3>
        <p style={{fontSize:11,color:"#829394",lineHeight:2}}>لضمان حصولك على موعد مناسب، يرجى التواصل مع العيادة لتأكيد أوقات الدوام المتاحة.</p>
        {workingHours.length ? workingHours.map((h) => <div className="hours-row" key={h.weekday}><span>{dayNames[h.weekday]}</span><b>{h.isOpen ? `${h.startTime} — ${h.endTime}` : "مغلق"}</b></div>) : <><div className="hours-row"><span>الحجز الإلكتروني</span><b>متاح عبر المساعد الذكي</b></div><div className="hours-row"><span>تأكيد المواعيد</span><b>حسب الأوقات المتاحة</b></div></>}
      </article>
      <article className="info-card" id="location"><div className="section-kicker" style={{textAlign:"right"}}>كيف تصل إلينا</div><h3>موقع العيادة</h3>
        <div className="map-panel"><div><div className="map-pin"><span>⌖</span></div><div className="map-caption">ابحث عن عيادة الشفاء على الخريطة</div></div></div>
        <a href={settings?.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings?.address || clinicName)}`} target="_blank" rel="noreferrer" style={{display:"inline-block",color:"#167d78",fontSize:10,fontWeight:700,marginTop:12}}>فتح خرائط Google ↗</a>
      </article>
    </div></section>

    <section id="booking" className="public-section" style={{textAlign:"center"}}>
      <div className="section-kicker">خطوتك الأولى</div><h2 className="section-title">موعدك صار أقرب وأسهل</h2>
      <p className="section-subtitle">ابدأ محادثة مع مساعد الحجز الذكي، وسيأخذك خطوة بخطوة لاختيار الخدمة والطبيب والوقت المناسب.</p>
      <a href="#booking" className="btn">ابدأ الحجز الآن <span>←</span></a>
      <p style={{fontSize:10,color:"#91a09e",marginTop:13}}>متاح عبر مساعد الحجز في أسفل الشاشة</p>
    </section>
    <footer className="public-footer"><b>{clinicName}</b>رعاية تهتم بابتسامتك · جميع الحقوق محفوظة © {new Date().getFullYear()}</footer>
    <ChatWidget />
  </main>;
}