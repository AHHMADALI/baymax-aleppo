"use client";
import { useState, useRef, useEffect } from "react";

type Msg = { from: "bot" | "user"; text: string };

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: "bot", text: "أهلاً بك! أنا مساعد العيادة الذكي 🤖 احكيلي شو الموعد اللي بدك تحجزه، وبساعدك خطوة بخطوة." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const userId = useRef("web-guest");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let id = window.localStorage.getItem("clinic-chat-session");
    if (!id) { id = `web-${window.crypto.randomUUID()}`; window.localStorage.setItem("clinic-chat-session", id); }
    userId.current = id;
  }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, open]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setMsgs((m) => [...m, { from: "user", text }]);
    setInput(""); setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: userId.current, message: text }),
      });
      const data = await res.json();
      setMsgs((m) => [...m, { from: "bot", text: data.reply }]);
    } catch {
      setMsgs((m) => [...m, { from: "bot", text: "خطأ في الاتصال، حاول مجدداً." }]);
    }
    setLoading(false);
  }

  return (
    <>
      <button onClick={() => setOpen(!open)}
        id="clinic-chat-trigger" aria-label="فتح مساعد الحجز" className="fixed bottom-6 left-6 w-14 h-14 rounded-full bg-teal-700 text-white text-2xl shadow-lg hover:scale-110 transition z-50 md:bottom-6" style={{boxShadow:"0 10px 28px rgba(22,125,120,.28)"}}>
        {open ? "✕" : "💬"}
      </button>
      {open && (
        <div className="clinic-chat-panel fixed bottom-24 left-4 right-4 sm:right-auto sm:left-6 w-auto sm:w-80 h-[28rem] bg-white rounded-2xl shadow-2xl flex flex-col z-50 border border-emerald-100">
          <div className="bg-teal-700 text-white p-3 rounded-t-2xl font-bold">🤖 وكيل الحجز بالذكاء الاصطناعي</div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={m.from === "user" ? "text-left" : ""}>
                <span className={`inline-block px-3 py-2 rounded-xl whitespace-pre-line ${
                  m.from === "user" ? "bg-teal-700 text-white" : "bg-gray-100 text-gray-800"
                }`}>{m.text}</span>
              </div>
            ))}
            {loading && <span className="inline-block px-3 py-2 rounded-xl bg-gray-100">يكتب...</span>}
            <div ref={bottomRef} />
          </div>
          <div className="p-2 flex gap-2 border-t">
            <input className="input !py-1" value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()} placeholder="اكتب رسالتك..." />
            <button onClick={send} className="btn !px-3">➤</button>
          </div>
        </div>
      )}
    </>
  );
}
