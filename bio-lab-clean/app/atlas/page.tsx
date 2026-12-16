"use client";

import { useState } from "react";
import NeuronAtlas from "@/components/atlas/NeuronAtlas";
import SynapseSimulation from "@/components/atlas/SynapseSimulation";

const tabs = [
  { id: "neuron", label: "العصبون التفاعلي", icon: "🧠", desc: "انقر على النقاط المرقّمة لتظهر رسمة مفصلة لكل جزء من العصبون." },
  { id: "synapse", label: "محاكاة المشبك العصبي", icon: "⚡", desc: "تابع خطوة بخطوة نقل الرسالة العصبية عبر المشبك مع الأيونات والمبلغ العصبي." },
] as const;

const planned = [
  "مقطع عرضي للنخاع الشوكي والقوس الانعكاسية",
  "جزر لانغرهانس والخلايا α وβ",
  "المحور الوطائي النخامي التناسلي والرقابة الرجعية",
  "الميتوكوندري والصانعة الخضراء بالتفصيل",
  "النيكليوزوم وجزيئة ADN ثلاثية الأبعاد",
  "الظهرة المحيطية والخندق وحركة الصفائح",
];

export default function AtlasPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("neuron");
  const current = tabs.find((t) => t.id === tab)!;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <h1 className="text-3xl font-extrabold">🧩 الأطلس التفاعلي</h1>
      <p className="mt-2 text-slate-400">الوحدة 1: التنظيم العصبي</p>

      <div className="mt-6 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="rounded-full border px-4 py-2 text-sm font-semibold transition"
            style={{
              borderColor: tab === t.id ? "#a78bfa" : "rgba(255,255,255,0.12)",
              background: tab === t.id ? "rgba(139,92,246,0.25)" : "rgba(255,255,255,0.04)",
            }}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      <p className="mb-6 mt-3 text-sm text-slate-300">{current.desc}</p>

      {tab === "neuron" ? <NeuronAtlas /> : <SynapseSimulation />}

      <section className="mt-12 rounded-3xl border border-dashed border-white/15 p-6">
        <h2 className="mb-3 font-bold">قريباً في الأطلس</h2>
        <ul className="grid gap-2 text-sm text-slate-400 sm:grid-cols-2">
          {planned.map((p) => (
            <li key={p}>◇ {p}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}