import { loginAction } from "./actions";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
export default async function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  if (await getSession()) redirect("/dashboard");
  return <main className="auth-page"><section className="auth-card"><div className="auth-mark">✚</div><p className="auth-eyebrow">CLINIC MANAGEMENT</p><h1>تسجيل الدخول</h1><p className="auth-muted">سجّل الدخول للوصول إلى لوحة إدارة العيادة.</p>
    {searchParams.error && <div className="auth-error">البريد الإلكتروني أو كلمة المرور غير صحيحة.</div>}
    <form action={loginAction} className="auth-form"><label>البريد الإلكتروني<input className="input" name="email" type="email" autoComplete="username" required /></label><label>كلمة المرور<input className="input" name="password" type="password" autoComplete="current-password" required /></label><button className="btn" type="submit">دخول إلى النظام</button></form><small>الوصول مخصص للمستخدمين الذين أنشأهم مالك النظام.</small>
  </section></main>;
}
