/* رسائل نجاح/خطأ عربية من إجراءات الداش بورد */
export default function Flash({ error, ok }: { error?: string; ok?: string }) {
  const e = typeof error === "string" ? error.slice(0, 300) : "";
  const o = typeof ok === "string" ? ok.slice(0, 300) : "";
  if (!e && !o) return null;
  return (
    <div className={`mb-6 rounded-xl px-4 py-3 font-semibold ${e ? "bg-red-50 text-red-700 border border-red-200" : "bg-green-50 text-green-700 border border-green-200"}`}
      role={e ? "alert" : "status"}>
      {e || o}
    </div>
  );
}
