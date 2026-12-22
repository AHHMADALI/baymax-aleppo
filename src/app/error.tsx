"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="card text-center space-y-4">
        <h1 className="text-2xl font-bold">حدث خطأ غير متوقع</h1>
        <p className="text-gray-500">حاول مجدداً، وإذا تكرر الخطأ تواصل مع إدارة العيادة.</p>
        <button onClick={reset} className="btn">إعادة المحاولة</button>
      </div>
    </main>
  );
}
