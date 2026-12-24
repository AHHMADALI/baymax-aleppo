"use client";
import { useState, type FormEvent } from "react";
export default function ClinicalFileUpload({ patientId }: { patientId: number }) {
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const formData = new FormData(event.currentTarget); formData.set("patientId",String(patientId));
    try { const response=await fetch("/api/clinical-files/upload",{method:"POST",body:formData}); const data=await response.json(); if(!response.ok) throw new Error(data.error||"فشل الرفع"); setMessage("تم رفع الملف بنجاح"); window.location.reload(); }
    catch(e){setMessage(e instanceof Error?e.message:"تعذر رفع الملف");} finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="card space-y-3"><h2 className="text-lg font-black">رفع صورة أو ملف طبي</h2><label className="block text-sm font-bold">نوع الملف<select className="input mt-2" name="category"><option value="panoramic">أشعة بانورامية</option><option value="xray">أشعة سن</option><option value="intraoral">صورة داخل الفم</option><option value="document">ملف طبي PDF</option><option value="other">أخرى</option></select></label><label className="block text-sm font-bold">اختيار الملف<input className="input mt-2" type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required/></label><p className="text-xs text-gray-500">الصيغ المدعومة: JPG, PNG, WEBP, PDF — الحد الأقصى 15MB.</p><button className="btn" disabled={busy}>{busy?"جارٍ الرفع...":"رفع الملف"}</button>{message&&<p className="text-sm" role="status">{message}</p>}</form>;
}
