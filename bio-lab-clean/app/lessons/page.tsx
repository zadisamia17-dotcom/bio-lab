"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  curriculumModules,
  microscopyLabels,
  searchCurriculum,
  type CurriculumModule,
  type DiveLevel,
  type ModuleId,
} from "@/data/curriculumData";

function LessonCard({
  m,
  l,
  open,
  studied,
  onToggle,
  onStudied,
  showModule,
}: {
  m: CurriculumModule;
  l: DiveLevel;
  open: boolean;
  studied: boolean;
  onToggle: () => void;
  onStudied: () => void;
  showModule: boolean;
}) {
  return (
    <article className="overflow-hidden rounded-3xl border bg-white/[0.04] transition" style={{ borderColor: open ? m.theme.glow : "rgba(255,255,255,0.1)" }}>
      <button onClick={onToggle} className="flex w-full items-center gap-4 p-5 text-right">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold text-white" style={{ background: m.theme.primary }}>
          {l.order}
        </span>
        <span className="min-w-0 flex-1">
          {showModule && (
            <span className="mb-1 block text-xs" style={{ color: m.theme.secondary }}>
              {m.icon} {m.title}
            </span>
          )}
          <span className="block text-lg font-bold">{l.title}</span>
          <span className="text-xs text-slate-400" dir="ltr">
            {l.zoomLevel}
          </span>
        </span>
        {studied && <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">✓ تمت دراسته</span>}
        <span className="text-slate-400">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-white/10 p-5">
          <section>
            <h4 className="mb-1 text-sm font-bold text-slate-300">الوصف العلمي</h4>
            <p className="leading-8">{l.description}</p>
          </section>
          <section className="rounded-2xl p-4" style={{ background: `${m.theme.primary}22` }}>
            <h4 className="mb-1 text-sm font-bold" style={{ color: m.theme.secondary }}>
              الوظيفة الحيوية
            </h4>
            <p className="leading-8">{l.vitalFunction}</p>
          </section>
          <section>
            <h4 className="mb-2 text-sm font-bold text-slate-300">المصطلحات المفتاحية</h4>
            <div className="flex flex-wrap gap-2">
              {l.keywords.map((k) => (
                <span key={k} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs">
                  {k}
                </span>
              ))}
            </div>
          </section>
          <p className="text-xs text-slate-400">
            📐 {l.realSize} · 🔭 {microscopyLabels[l.microscopyType]}
          </p>
          <section className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
            <h4 className="mb-1 text-sm font-bold text-amber-200">🎯 سؤال للتفكير</h4>
            <p className="leading-8 text-amber-50">{l.challengeQuestion}</p>
          </section>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/teacher?module=${m.id}&level=${l.order}`}
              className="rounded-xl bg-gradient-to-l from-violet-500 to-cyan-400 px-4 py-2 text-sm font-bold text-white transition hover:brightness-110"
            >
              🎓 اسأل الأستاذ عن هذا الدرس
            </Link>
            <button onClick={onStudied} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold transition hover:bg-white/10">
              {studied ? "إلغاء علامة الدراسة" : "✓ وضع علامة: درستُه"}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export default function LessonsPage() {
  const [moduleId, setModuleId] = useState<ModuleId>(curriculumModules[0].id);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [studied, setStudied] = useState<Record<string, boolean>>({});

  const searching = q.trim().length > 0;
  const items = useMemo(() => {
    if (searching) return searchCurriculum(q);
    const m = curriculumModules.find((x) => x.id === moduleId)!;
    return m.levels.map((l) => ({ module: m, level: l }));
  }, [q, moduleId, searching]);

  const totalStudied = Object.values(studied).filter(Boolean).length;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">📚 الدروس</h1>
          <p className="mt-1 text-slate-400">كل وحدات المنهاج في مكان واحد</p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm">
          المدروس: <b className="text-emerald-300">{totalStudied}</b> / 30
        </span>
      </div>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="ابحث عن مصطلح أو درس... مثل: الأنسولين، نيكليوزوم، بازلت"
        className="mt-6 w-full rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm outline-none transition placeholder:text-slate-500 focus:border-violet-400"
      />

      {!searching && (
        <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
          {curriculumModules.map((m) => {
            const done = m.levels.filter((l) => studied[l.id]).length;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setModuleId(m.id);
                  setOpen(null);
                }}
                className="shrink-0 rounded-2xl border px-4 py-2 text-sm font-semibold transition"
                style={{
                  borderColor: moduleId === m.id ? m.theme.glow : "rgba(255,255,255,0.1)",
                  background: moduleId === m.id ? `${m.theme.primary}33` : "rgba(255,255,255,0.03)",
                }}
              >
                {m.icon} {m.title}
                <span className="mr-2 text-xs text-slate-400">{done}/5</span>
              </button>
            );
          })}
        </div>
      )}

      {searching && <p className="mt-4 text-sm text-slate-400">{items.length} نتيجة</p>}

      <div className="mt-5 space-y-4">
        {items.map(({ module: m, level: l }) => (
          <LessonCard
            key={l.id}
            m={m}
            l={l}
            showModule={searching}
            open={open === l.id}
            studied={!!studied[l.id]}
            onToggle={() => setOpen(open === l.id ? null : l.id)}
            onStudied={() => setStudied((s) => ({ ...s, [l.id]: !s[l.id] }))}
          />
        ))}
        {items.length === 0 && <p className="py-16 text-center text-slate-400">لا توجد نتائج مطابقة.</p>}
      </div>
    </main>
  );
}