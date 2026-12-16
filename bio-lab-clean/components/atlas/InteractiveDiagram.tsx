"use client";

import { useState, type ReactNode } from "react";

export interface DiagramPart {
  id: string;
  label: string;
  /** موضع النقطة التفاعلية على الرسم الرئيسي */
  x: number;
  y: number;
  summary: string;
  facts: string[];
  /** رسمة مفصلة داخل viewBox="0 0 300 220" */
  detail: ReactNode;
}

interface Props {
  viewBox: string;
  base: ReactNode;
  parts: DiagramPart[];
  accent?: string;
}

export default function InteractiveDiagram({ viewBox, base, parts, accent = "#a78bfa" }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const cur = parts.find((p) => p.id === active) ?? null;
  const idx = cur ? parts.indexOf(cur) : -1;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <style>{`@keyframes detailIn { from { opacity: 0; transform: scale(0.92) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }`}</style>

      {/* الرسم الرئيسي */}
      <div>
        <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-3">
          <svg viewBox={viewBox} className="w-full">
            {base}
            {parts.map((p, i) => {
              const on = p.id === active;
              const h = hover === p.id;
              return (
                <g
                  key={p.id}
                  onClick={() => setActive(p.id)}
                  onMouseEnter={() => setHover(p.id)}
                  onMouseLeave={() => setHover(null)}
                  style={{ cursor: "pointer" }}
                >
                  {!on && (
                    <circle cx={p.x} cy={p.y} r="13" fill="none" stroke={accent} strokeWidth="2" pointerEvents="none">
                      <animate attributeName="r" values="13;27;13" dur="2.2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.8;0;0.8" dur="2.2s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle cx={p.x} cy={p.y} r={on ? 17 : 13} fill={on ? "#facc15" : accent} stroke="#fff" strokeWidth="2.5" />
                  <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={on ? "#1e1b4b" : "#fff"}>
                    {i + 1}
                  </text>
                  {(h || on) && (
                    <text
                      x={p.x}
                      y={p.y - 24}
                      textAnchor="middle"
                      fontSize="15"
                      fontWeight="700"
                      fill="#fff"
                      stroke="#0f172a"
                      strokeWidth="5"
                      paintOrder="stroke"
                    >
                      {p.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {parts.map((p, i) => (
            <button
              key={p.id}
              onClick={() => setActive(p.id)}
              onMouseEnter={() => setHover(p.id)}
              onMouseLeave={() => setHover(null)}
              className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition"
              style={{
                borderColor: active === p.id ? "#facc15" : "rgba(255,255,255,0.12)",
                background: active === p.id ? "rgba(250,204,21,0.12)" : "rgba(255,255,255,0.04)",
              }}
            >
              <span className="grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: accent }}>
                {i + 1}
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* لوحة التفاصيل */}
      <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:sticky lg:top-6">
        {!cur ? (
          <div className="grid place-items-center py-16 text-center">
            <div className="text-6xl">👆</div>
            <h3 className="mt-4 text-xl font-bold">انقر على أي نقطة مرقّمة</h3>
            <p className="mt-2 max-w-xs text-sm leading-7 text-slate-400">ستظهر هنا رسمة مكبّرة ومفصلة للجزء الذي اخترته مع شرحه العلمي.</p>
          </div>
        ) : (
          <div key={cur.id} style={{ animation: "detailIn 0.45s cubic-bezier(0.2,0.8,0.2,1) both" }}>
            <svg viewBox="0 0 300 220" className="w-full rounded-2xl border border-white/10 bg-slate-950">
              {cur.detail}
            </svg>
            <h3 className="mt-4 text-2xl font-extrabold">{cur.label}</h3>
            <p className="mt-2 leading-8 text-slate-200">{cur.summary}</p>
            <ul className="mt-3 space-y-2">
              {cur.facts.map((f) => (
                <li key={f} className="flex gap-2 text-sm leading-7 text-slate-300">
                  <span style={{ color: accent }}>◆</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setActive(parts[(idx - 1 + parts.length) % parts.length].id)}
                className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2 text-sm font-semibold transition hover:bg-white/10"
              >
                → السابق
              </button>
              <button
                onClick={() => setActive(parts[(idx + 1) % parts.length].id)}
                className="flex-1 rounded-xl py-2 text-sm font-bold text-white transition hover:brightness-110"
                style={{ background: accent }}
              >
                التالي ←
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}