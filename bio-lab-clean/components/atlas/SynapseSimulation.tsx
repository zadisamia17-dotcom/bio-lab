"use client";

import { useEffect, useState } from "react";

const steps = [
  {
    title: "وصول كمون العمل",
    text: "يصل كمون العمل إلى الانتفاخ الانتهائي للنهاية المحورية فيزول استقطاب الغشاء قبل المشبكي.",
    potential: "-70 mV",
  },
  {
    title: "فتح قنوات +Ca²⁺ المرتبطة بالفولطية",
    text: "يؤدي زوال الاستقطاب إلى فتح قنوات +Ca²⁺ المرتبطة بالفولطية فيدخل الكلس إلى الانتفاخ الانتهائي.",
    potential: "-70 mV",
  },
  {
    title: "الإطراح الخلوي وتحرير الأستيل كولين",
    text: "يحرّض دخول +Ca²⁺ اندماج الحويصلات المشبكية مع الغشاء قبل المشبكي، فيتحرر المبلغ العصبي (الأستيل كولين) في الشق المشبكي.",
    potential: "-70 mV",
  },
  {
    title: "ارتباط المبلغ بالمستقبلات ودخول +Na⁺",
    text: "يرتبط الأستيل كولين بمستقبلات غشائية نوعية هي قنوات مرتبطة كيميائياً، فتنفتح ويدخل +Na⁺ مسبباً زوال استقطاب الغشاء بعد المشبكي: كمون بعد مشبكي منبه (PPSE).",
    potential: "≈ -60 mV (PPSE)",
  },
  {
    title: "تفكيك المبلغ العصبي",
    text: "يفكك إنزيم الأستيل كولين استراز الأستيل كولين إلى كولين وخلات، فتُغلق القنوات ويعود الكمون إلى قيمته الأولى، ويُعاد امتصاص الكولين لإعادة تركيب المبلغ.",
    potential: "-70 mV",
  },
];

const channelsX = [230, 320, 410];
const vesicleList = [
  { x: 150, y: 150, fuse: false },
  { x: 200, y: 112, fuse: false },
  { x: 230, y: 130, fuse: true },
  { x: 320, y: 112, fuse: true },
  { x: 410, y: 130, fuse: true },
  { x: 470, y: 112, fuse: false },
  { x: 500, y: 150, fuse: false },
];
const achDots = [
  [230, 228], [240, 236], [250, 226], [315, 232], [325, 224], [335, 238], [405, 230], [415, 226], [425, 238], [290, 245], [370, 244], [350, 228],
];

export default function SynapseSimulation() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (step < 4) setStep(step + 1);
      else setPlaying(false);
    }, 3400);
    return () => clearTimeout(t);
  }, [playing, step]);

  const open = (n: number) => step === n;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-3">
        <svg viewBox="0 0 640 440" className="w-full">
          <defs>
            <marker id="arrS" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L10 5 L0 10 z" fill="#fde047" />
            </marker>
          </defs>

          {/* الانتفاخ الانتهائي */}
          <path d="M100 20 H540 V190 Q540 210 520 210 H120 Q100 210 100 190 Z" fill="#7c2d12" fillOpacity="0.35" stroke="#fb923c" strokeWidth="4" />
          <ellipse cx="170" cy="70" rx="38" ry="20" fill="#fb7185" fillOpacity="0.45" stroke="#fb7185" strokeWidth="2" />
          <path d="M146 70 q6 -8 12 0 t12 0 t12 0 t12 0" stroke="#fff" strokeWidth="1.5" fill="none" />

          {/* كمون العمل */}
          {step === 0 && (
            <g>
              <text x="320" y="64" textAnchor="middle" fontSize="44">
                ⚡
                <animate attributeName="opacity" values="1;0.3;1" dur="1s" repeatCount="indefinite" />
              </text>
              <text x="320" y="92" textAnchor="middle" fontSize="14" fill="#fde047">
                كمون العمل
              </text>
            </g>
          )}

          {/* الحويصلات */}
          {vesicleList.map((v, i) => {
            const fused = v.fuse && step >= 2;
            return (
              <g key={i} style={{ transform: `translateY(${fused ? 205 - v.y - 6 : 0}px)`, transition: "transform 1s ease" }}>
                <circle cx={v.x} cy={v.y} r="14" fill="#fde68a" stroke="#f59e0b" strokeWidth="2.5" opacity={fused && step >= 3 ? 0.55 : 1} />
                {!fused && (
                  <>
                    <circle cx={v.x - 4} cy={v.y - 2} r="2.4" fill="#7c2d12" />
                    <circle cx={v.x + 4} cy={v.y + 2} r="2.4" fill="#7c2d12" />
                    <circle cx={v.x + 3} cy={v.y - 4} r="2.4" fill="#7c2d12" />
                  </>
                )}
              </g>
            );
          })}

          {/* قنوات +Ca²⁺ */}
          {channelsX.map((x) => (
            <g key={`ca${x}`}>
              <rect x={x - 28} y="204" width="14" height="14" rx="3" fill={step >= 1 && step <= 2 ? "#4ade80" : "#475569"} style={{ transition: "fill 0.6s" }} />
              <rect x={x + 14} y="204" width="14" height="14" rx="3" fill={step >= 1 && step <= 2 ? "#4ade80" : "#475569"} style={{ transition: "fill 0.6s" }} />
            </g>
          ))}
          {step >= 1 && step <= 2 &&
            [202, 292, 382].map((x) => (
              <text key={x} x={x} fontSize="13" fontWeight="700" fill="#4ade80" textAnchor="middle">
                Ca²⁺
                <animate attributeName="y" values="262;206" dur="1.6s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0;1;0" dur="1.6s" repeatCount="indefinite" />
              </text>
            ))}

          {/* الشق المشبكي */}
          <rect x="100" y="218" width="440" height="72" fill="#0b1220" opacity="0.9" />
          <text x="580" y="258" textAnchor="middle" fontSize="12" fill="#94a3b8">
            الشق
          </text>
          <text x="580" y="274" textAnchor="middle" fontSize="12" fill="#94a3b8">
            المشبكي
          </text>

          {/* جزيئات الأستيل كولين */}
          {achDots.map(([x, y], i) => (
            <g
              key={i}
              style={{
                transform: `translateY(${step === 3 ? 24 : 0}px)`,
                opacity: step < 2 ? 0 : step === 4 ? (i % 3 === 0 ? 0.35 : 0) : 1,
                transition: "transform 1s ease, opacity 1s ease",
              }}
            >
              <circle cx={x} cy={y} r="5" fill="#fde047" stroke="#ca8a04" strokeWidth="1.5" />
            </g>
          ))}

          {/* إنزيم الأستيل كولين استراز */}
          {step === 4 &&
            [270, 360].map((x) => (
              <g key={x} transform={`translate(${x} 250)`}>
                <path d="M0 0 L16 -9 A18 18 0 1 0 16 9 Z" fill="#84cc16" stroke="#365314" strokeWidth="2">
                  <animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="1.2s" repeatCount="indefinite" />
                </path>
              </g>
            ))}
          {step === 4 && (
            <>
              <text x="315" y="236" textAnchor="middle" fontSize="12" fill="#bef264">
                أستيل كولين استراز
              </text>
              <path d="M510 282 Q560 250 522 216" stroke="#fde047" strokeWidth="2.5" strokeDasharray="5 5" fill="none" markerEnd="url(#arrS)" />
              <text x="565" y="236" textAnchor="middle" fontSize="11" fill="#fde047">
                كولين
              </text>
            </>
          )}

          {/* الغشاء بعد المشبكي */}
          <rect x="100" y="290" width="440" height="130" fill={open(3) ? "#0e7490" : "#0c4a6e"} opacity="0.5" style={{ transition: "fill 0.8s" }} />
          <path d="M100 290 H540" stroke="#38bdf8" strokeWidth="6" />
          {channelsX.map((x) => (
            <rect key={`rc${x}`} x={x - 14} y="283" width="28" height="20" rx="4" fill={open(3) ? "#4ade80" : "#475569"} stroke="#0f172a" strokeWidth="2" style={{ transition: "fill 0.6s" }} />
          ))}
          {open(3) &&
            channelsX.map((x) => (
              <text key={`na${x}`} x={x} fontSize="13" fontWeight="700" fill="#4ade80" textAnchor="middle">
                Na⁺
                <animate attributeName="y" values="270;350" dur="1.5s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0;1;0" dur="1.5s" repeatCount="indefinite" />
              </text>
            ))}

          {/* تسميات */}
          <text x="320" y="38" textAnchor="middle" fontSize="13" fill="#fdba74">
            الانتفاخ الانتهائي (الغشاء قبل المشبكي)
          </text>
          <text x="320" y="410" textAnchor="middle" fontSize="13" fill="#7dd3fc">
            الغشاء بعد المشبكي
          </text>
        </svg>

        <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm">
          <span className="text-slate-400">كمون الغشاء بعد المشبكي</span>
          <span className="font-extrabold tabular-nums text-cyan-300" dir="ltr">
            {steps[step].potential}
          </span>
        </div>
      </div>

      {/* التحكم */}
      <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
        <h3 className="mb-3 text-lg font-bold">مراحل نقل الرسالة العصبية عبر المشبك</h3>
        <ol className="space-y-2">
          {steps.map((s, i) => (
            <li key={s.title}>
              <button
                onClick={() => {
                  setPlaying(false);
                  setStep(i);
                }}
                className="flex w-full items-start gap-3 rounded-xl border px-3 py-2 text-right text-sm transition"
                style={{
                  borderColor: i === step ? "#facc15" : "rgba(255,255,255,0.08)",
                  background: i === step ? "rgba(250,204,21,0.1)" : i < step ? "rgba(255,255,255,0.05)" : "transparent",
                  opacity: i > step ? 0.6 : 1,
                }}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold" style={{ background: i <= step ? "#facc15" : "rgba(255,255,255,0.1)", color: i <= step ? "#1e1b4b" : "#cbd5e1" }}>
                  {i + 1}
                </span>
                <span>{s.title}</span>
              </button>
            </li>
          ))}
        </ol>

        <p className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-8 text-amber-50">{steps[step].text}</p>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => {
              setPlaying(false);
              setStep(Math.max(0, step - 1));
            }}
            disabled={step === 0}
            className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-30"
          >
            → السابق
          </button>
          <button
            onClick={() => {
              setPlaying(false);
              setStep(Math.min(4, step + 1));
            }}
            disabled={step === 4}
            className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-30"
          >
            التالي ←
          </button>
        </div>
        <button
          onClick={() => {
            if (playing) return setPlaying(false);
            if (step === 4) setStep(0);
            setPlaying(true);
          }}
          className="mt-2 w-full rounded-xl bg-gradient-to-l from-violet-500 to-cyan-400 py-3 text-sm font-bold text-white transition hover:brightness-110"
        >
          {playing ? "⏸ إيقاف" : step === 4 ? "↻ إعادة التشغيل" : "▶ تشغيل المحاكاة"}
        </button>
      </div>
    </div>
  );
}