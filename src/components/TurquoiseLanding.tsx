"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { heroImg, roomImg, doctorImg } from "./landing-images";

/**
 * Turquoise landing page (approved design from
 * ahhmadali.github.io/baymax-aleppo/turquoise-dental) wired to this
 * system's real data: services/doctors/settings come from the dashboard,
 * the booking form creates a real appointment via /api/booking, and the
 * staff login links to /login. Dashboard code is untouched.
 */
export type LandingDoctor = { id: number; name: string; specialty: string; imageUrl?: string | null };
export type LandingService = { id: number; name: string; durationMin: number; price: number };
export type LandingHour = { weekday: number; isOpen: boolean; startTime: string; endTime: string };

const ICONS = ["🩺", "✨", "😁", "🔩", "👑", "🧒", "🦷", "💎"];
const TIMES: string[] = [];
for (let m = 10 * 60; m <= 16 * 60 + 30; m += 30)
  TIMES.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);

export default function TurquoiseLanding(props: {
  clinicName: string;
  tagline: string;
  phone: string;
  address: string;
  mapUrl: string;
  doctors: LandingDoctor[];
  services: LandingService[];
  hours: LandingHour[];
  appointmentCount: number;
}) {
  const { clinicName, tagline, phone, address, mapUrl, doctors, services, hours, appointmentCount } = props;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const dayNames = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const openDays = hours.filter((h) => h.isOpen);
  const hoursText = openDays.length
    ? `${dayNames[openDays[0].weekday]} – ${dayNames[openDays[openDays.length - 1].weekday]}: ${openDays[0].startTime} – ${openDays[0].endTime}`
    : "الحجز الإلكتروني متاح على مدار الساعة";

  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (sending) return;
    const f = new FormData(ev.currentTarget);
    setSending(true);
    setMsg(null);
    try {
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(f.get("name") || ""),
          phone: String(f.get("phone") || ""),
          serviceId: Number(f.get("serviceId")),
          doctorId: Number(f.get("doctorId")),
          date: String(f.get("date") || ""),
          time: String(f.get("time") || ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMsg({ ok: true, text: data.message || "تم استلام حجزك بنجاح." });
        ev.currentTarget.reset();
      } else setMsg({ ok: false, text: data.error || "تعذّر إتمام الحجز، حاول مجدداً." });
    } catch {
      setMsg({ ok: false, text: "خطأ في الاتصال، حاول مجدداً." });
    }
    setSending(false);
  }

  return (
    <>
      <div className="topbar"><div className="wrap">
        <span>📍 <b>{address || "حلب، سوريا"}</b></span>
        <span>🕙 <b>{hoursText}</b></span>
        {phone && <span>📞 للحجز: <b dir="ltr">{phone}</b></span>}
      </div></div>

      <header><div className="wrap nav">
        <a className="logo" href="#"><span className="logo-mark">🦷</span><span>{clinicName}<small>{tagline}</small></span></a>
        <nav className="links">
          <a href="#services">خدماتنا</a><a href="#about">عن العيادة</a><a href="#doctors">أطباؤنا</a><a href="#reviews">آراء مرضانا</a><a href="#contact">تواصل معنا</a>
        </nav>
        <div style={{ display: "flex", gap: ".6rem", alignItems: "center" }}>
          <Link className="tq-login" href="/login">دخول الطاقم</Link>
          <a className="btn small" href="#booking">احجز موعدك</a>
        </div>
      </div></header>

      <section className="hero" style={{ paddingTop: "4.2rem" }}><div className="wrap">
        <div className="hero-grid">
          <div>
            <span className="badge"><i /> رعاية أسنان حديثة في حلب</span>
            <h1>ابتسامة صحية<br />بثقة <span className="hl">تليق بك</span></h1>
            <p className="lead">نرافقك نحو ابتسامة صحية وواثقة بخدمات طب وتجميل الأسنان، مع حجز إلكتروني فوري يصل مباشرة إلى نظام العيادة.</p>
            <div className="hero-cta">
              <a className="btn" href="#booking">احجز موعدك الآن ←</a>
              <a className="btn ghost" href="#services">اكتشف خدماتنا</a>
            </div>
            <div className="trust"><span>تعقيم كامل</span><span>أجهزة حديثة</span><span>حجز فوري</span></div>
          </div>
          <div className="hero-photo">
            <img src={heroImg} alt="طبيب أسنان يشرح خطة العلاج لمريضة" />
            <div className="float-card fc1"><div className="ic">📅</div><div><b>حجز إلكتروني</b><small>موعدك يصل للعيادة فوراً</small></div></div>
            <div className="float-card fc2"><div className="ic">⭐</div><div><b>رعاية باهتمام</b><small className="stars">★★★★★</small></div></div>
          </div>
        </div>
        <div className="stats">
          <div className="stat"><b>{services.length}+</b><span>خدمات طبية</span></div>
          <div className="stat"><b>{doctors.length}+</b><span>أطباء مختصون</span></div>
          <div className="stat"><b>{appointmentCount}+</b><span>حجز عبر النظام</span></div>
          <div className="stat"><b>24/7</b><span>حجز إلكتروني</span></div>
        </div>
      </div></section>

      <section id="services" className="services"><div className="wrap">
        <div className="sec-head reveal">
          <div className="kicker">خدماتنا الطبية</div>
          <h2>عناية متكاملة لابتسامتك</h2>
          <p>خدمات حقيقية من نظام العيادة — اختر خدمتك واحجز مباشرة.</p>
        </div>
        <div className="grid3">
          {services.map((s, i) => (
            <div className="card reveal" key={s.id}>
              <div className="ic">{ICONS[i % ICONS.length]}</div>
              <h3>{s.name}</h3>
              <p>مدة الجلسة {s.durationMin} دقيقة، بخطة علاج واضحة ومتابعة بعد الجلسة.</p>
              <div className="price">
                <span><small>السعر</small><b>{s.price > 0 ? `${s.price} $` : "عند الاستشارة"}</b></span>
                <a href="#booking">احجز ←</a>
              </div>
            </div>
          ))}
          {services.length === 0 && <p style={{ textAlign: "center", color: "#5b7285" }}>سيتم عرض الخدمات هنا قريباً.</p>}
        </div>
      </div></section>

      <section id="about"><div className="wrap">
        <div className="about-grid">
          <div className="about-photo reveal">
            <img src={roomImg} alt="غرفة علاج حديثة في العيادة" />
            <div className="exp"><b>تقنيات حديثة</b>تشخيص وعلاج دقيق</div>
          </div>
          <div className="reveal">
            <div className="kicker">عن العيادة</div>
            <h2>عيادة تجمع الخبرة<br />والتقنية والاهتمام</h2>
            <p style={{ color: "#5b7285" }}>من الفحص الأول حتى اكتمال العلاج، نتابع حالتك بخطة واضحة وملف طبي إلكتروني، وتذكير بمواعيدك حتى لا يفوتك شيء.</p>
            <div className="feat">
              <div><b>ملف طبي إلكتروني</b><span>تاريخك العلاجي محفوظ ومتاح لطبيبك</span></div>
              <div><b>تعقيم صارم</b><span>بروتوكولات تعقيم كاملة لكل أداة</span></div>
              <div><b>خطة علاج واضحة</b><span>تعرف خطواتك وتكلفتها من البداية</span></div>
              <div><b>تذكير بالمواعيد</b><span>حجز وتأكيد وتذكير إلكتروني</span></div>
            </div>
            <div style={{ marginTop: "1.8rem" }}><a className="btn" href="#booking">ابدأ بفحصك الأول</a></div>
          </div>
        </div>
      </div></section>

      <section id="doctors" className="doctors"><div className="wrap">
        <div className="sec-head reveal">
          <div className="kicker" style={{ color: "#08d3d8" }}>فريقنا الطبي</div>
          <h2>بين أيدٍ خبيرة</h2>
          <p>أطباء العيادة من نظامنا مباشرة — اختر طبيبك عند الحجز.</p>
        </div>
        <div className="doc-grid">
          {doctors.map((d, i) => (
            <article className="doc reveal" key={d.id}>
              {d.imageUrl ? <img src={d.imageUrl} alt={`د. ${d.name}`} /> : i === 0 ? <img src={doctorImg} alt={`د. ${d.name}`} /> : <div className="avatar-big">✚</div>}
              <div className="body">
                <h3>د. {d.name}</h3>
                <div className="role">{d.specialty}</div>
                <p>رعاية مهنية واهتمام شخصي بكل مراجع، من التشخيص حتى المتابعة.</p>
              </div>
            </article>
          ))}
          {doctors.length === 0 && <p style={{ textAlign: "center" }}>سيتم إضافة معلومات الأطباء قريباً.</p>}
        </div>
      </div></section>

      <section id="reviews" className="testi"><div className="wrap">
        <div className="sec-head reveal">
          <div className="kicker">آراء مرضانا</div>
          <h2>ابتسامات تتحدث عنا</h2>
        </div>
        <div className="grid3">
          {[
            ["تجربة مريحة من الحجز حتى نهاية العلاج، وشرح واضح لكل خطوة.", "مريض زراعة"],
            ["الحجز الإلكتروني وفّر عليّ الانتظار، والموعد كان دقيقاً.", "مريضة تقويم"],
            ["اهتمام حقيقي وتعقيم يطمئن، أنصح فيهم بقوة.", "مريض علاج عصب"],
          ].map(([text, who]) => (
            <div className="card reveal" key={who}>
              <div className="quote">”</div>
              <p>{text}</p>
              <div className="who"><div className="avatar">{who[0]}</div><div><b>{who}</b><small className="stars">★★★★★</small></div></div>
            </div>
          ))}
        </div>
      </div></section>

      <section id="booking" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="booking reveal">
          <div>
            <div className="kicker" style={{ color: "#08d3d8" }}>احجز موعدك</div>
            <h2>موعدك صار أقرب وأسهل</h2>
            <p>عبّئ النموذج وسيصل حجزك مباشرة إلى نظام العيادة، أو تحدث مع مساعد الحجز في أسفل الشاشة.</p>
            <ul>
              <li>حجز فوري بدون انتظار</li>
              <li>تأكيد من العيادة قبل الموعد</li>
              <li>إمكانية التعديل أو الإلغاء بالتواصل معنا</li>
            </ul>
          </div>
          <form onSubmit={submit}>
            <h3>طلب حجز موعد</h3>
            <label>الاسم الكامل</label>
            <input name="name" required placeholder="مثال: أحمد محمد" />
            <label>رقم الهاتف (واتساب)</label>
            <input name="phone" required dir="ltr" style={{ textAlign: "right" }} placeholder="+963 9XX XXX XXX" />
            <label>الخدمة</label>
            <select name="serviceId" required defaultValue="">
              <option value="" disabled>اختر الخدمة</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <label>الطبيب</label>
            <select name="doctorId" required defaultValue="">
              <option value="" disabled>اختر الطبيب</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name} — {d.specialty}</option>)}
            </select>
            <label>التاريخ</label>
            <input name="date" type="date" required />
            <label>الوقت</label>
            <select name="time" required defaultValue="">
              <option value="" disabled>اختر الوقت</option>
              {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button className="btn" type="submit" disabled={sending}>{sending ? "جارٍ الحجز…" : "تأكيد الحجز"}</button>
            {msg && <div className={`form-msg ${msg.ok ? "ok" : "err"}`}>{msg.text}</div>}
            <p className="note">أوقات الحجز الإلكتروني: الاثنين–الجمعة، 10:00–16:30</p>
          </form>
        </div>
      </div></section>

      <section id="contact" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="info-grid">
          <div className="info reveal"><div className="ic">📍</div><h3>العنوان</h3><p>{address || "حلب، سوريا"}</p>
            <a href={mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || clinicName)}`} target="_blank" rel="noreferrer" style={{ color: "#0fb5ba", fontWeight: 800 }}>فتح خرائط Google ↗</a></div>
          <div className="info reveal"><div className="ic">🕙</div><h3>أوقات الدوام</h3><p>{hoursText}</p></div>
          <div className="info reveal"><div className="ic">📞</div><h3>تواصل معنا</h3><p dir="ltr">{phone || "عبر نموذج الحجز"}</p></div>
        </div>
      </div></section>

      <footer><div className="wrap">
        <div className="foot">
          <a className="logo" href="#"><span className="logo-mark">🦷</span><span>{clinicName}<small style={{ color: "#8fb6c6" }}>{tagline}</small></span></a>
          <nav style={{ display: "flex", gap: "1.4rem", fontWeight: 700 }}>
            <a href="#services">خدماتنا</a><a href="#doctors">أطباؤنا</a><a href="#booking">احجز موعدك</a><Link href="/login">دخول الطاقم</Link>
          </nav>
        </div>
        <div className="copy">{clinicName} — رعاية تهتم بابتسامتك · جميع الحقوق محفوظة © {new Date().getFullYear()}</div>
      </div></footer>
    </>
  );
}
