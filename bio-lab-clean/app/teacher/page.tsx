"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { curriculumModules } from "@/data/curriculumData";

type Msg = { role: "user" | "assistant"; content: string };

const STORAGE_KEY = "biolab-teacher-chat-v1";

const suggestions = [
  "اشرح لي هذا الدرس بطريقة مبسطة",
  "اطرح عليّ 3 أسئلة تدريبية متدرجة",
  "لخّص لي أهم المصطلحات",
  "أعطني تمريناً على نمط البكالوريا",
  "ما الأخطاء الشائعة في هذا الدرس؟",
];

function TeacherChat() {
  const params = useSearchParams();
  const [moduleId, setModuleId] = useState<string>(params.get("module") ?? "");
  const [level, setLevel] = useState<number>(Number(params.get("level") ?? 0) || 0);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const mod = curriculumModules.find((m) => m.id === moduleId);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setMessages(JSON.parse(raw));
    } catch {
      /* تجاهل */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || loading) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-60)));
    } catch {
      /* تجاهل */
    }
  }, [messages, ready, loading]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;
    setError(null);
    setInput("");
    const history: Msg[] = [...messages, { role: "user", content }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setLoading(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/teacher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history, context: { moduleId: moduleId || undefined, level: level || undefined } }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "حدث خطأ غير متوقع");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: acc }]);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message);
        setMessages(history);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  return (
    <main className="mx-auto flex h-[calc(100vh-5rem)] max-w-4xl flex-col px-4 py-5 md:h-screen">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-violet-500 text-2xl shadow-lg">🎓</span>
          <div>
            <h1 className="text-xl font-extrabold">الأستاذ الذكي</h1>
            <p className="text-xs text-slate-400">علوم الطبيعة والحياة · 2 ثانوي علوم تجريبية</p>
          </div>
        </div>
        <button
          onClick={() => {
            setMessages([]);
            setError(null);
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch {
              /* تجاهل */
            }
          }}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs transition hover:bg-white/10"
        >
          🗑 محادثة جديدة
        </button>
      </header>

      {/* سياق الدرس */}
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <select
          value={moduleId}
          onChange={(e) => {
            setModuleId(e.target.value);
            setLevel(0);
          }}
          className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2"
        >
          <option value="">كل المنهاج</option>
          {curriculumModules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.icon} {m.title}
            </option>
          ))}
        </select>
        {mod && (
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2">
            <option value={0}>كل مستويات الوحدة</option>
            {mod.levels.map((l) => (
              <option key={l.id} value={l.order}>
                {l.order}. {l.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* الرسائل */}
      <div className="flex-1 space-y-4 overflow-y-auto rounded-3xl border border-white/10 bg-white/[0.03] p-4">
        {messages.length === 0 && (
          <div className="grid h-full place-items-center text-center">
            <div>
              <div className="text-6xl">👋</div>
              <h2 className="mt-3 text-xl font-bold">مرحباً! أنا أستاذك في علوم الطبيعة والحياة</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-400">اختر الوحدة أو الدرس من الأعلى، ثم اسألني أي شيء، أو اطلب مني أن أختبرك.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs transition hover:bg-white/10">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "" : ""}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-lg ${m.role === "user" ? "bg-violet-500/30" : "bg-rose-500/30"}`}>{m.role === "user" ? "🧑‍🎓" : "🎓"}</span>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-8 ${
                m.role === "user" ? "bg-violet-500/20" : "bg-white/[0.06]"
              }`}
            >
              {m.content || (loading && i === messages.length - 1 ? <span className="animate-pulse text-slate-400">الأستاذ يكتب...</span> : null)}
            </div>
          </div>
        ))}
        {error && <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">⚠️ {error}</div>}
        <div ref={bottomRef} />
      </div>

      {/* حقل الإدخال */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-3 flex items-end gap-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={2}
          placeholder="اكتب سؤالك هنا... (Enter للإرسال، Shift+Enter لسطر جديد)"
          className="flex-1 resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none transition placeholder:text-slate-500 focus:border-violet-400"
        />
        {loading ? (
          <button type="button" onClick={() => abortRef.current?.abort()} className="rounded-2xl bg-red-500/80 px-5 py-3 text-sm font-bold text-white">
            ■ إيقاف
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} className="rounded-2xl bg-gradient-to-l from-violet-500 to-cyan-400 px-6 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40">
            إرسال
          </button>
        )}
      </form>
    </main>
  );
}

export default function TeacherPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-400">جارٍ التحميل...</div>}>
      <TeacherChat />
    </Suspense>
  );
}