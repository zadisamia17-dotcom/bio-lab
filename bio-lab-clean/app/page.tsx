import Link from "next/link";
import { curriculumModules, getAllKeywords, TOTAL_LEVELS, TOTAL_MODULES } from "@/data/curriculumData";

const features = [
  { href: "/lab", icon: "🔬", title: "مختبر الغوص", text: "انزل من العضوية حتى الجزيء عبر 5 مستويات تكبير لكل وحدة.", color: "#7C3AED" },
  { href: "/atlas", icon: "🧩", title: "الأطلس التفاعلي", text: "انقر على أي جزء من الرسم لتظهر لك رسمة مفصلة وشرحه. وفيه محاكاة متحركة للمشبك العصبي.", color: "#0891B2" },
  { href: "/lessons", icon: "📚", title: "كل الدروس في مكان واحد", text: "جميع الوحدات والمستويات مع البحث والتصفح وتتبع ما درسته.", color: "#16A34A" },
  { href: "/teacher", icon: "🎓", title: "الأستاذ الذكي", text: "دردشة مع أستاذ يشرح بالمصطلحات الرسمية ويختبرك ويصحح إجاباتك.", color: "#E11D48" },
];

export default function Home() {
  return (
    <main className="relative mx-auto max-w-6xl px-5 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: "radial-gradient(50rem 30rem at 85% -10%, #7c3aed33, transparent 60%), radial-gradient(40rem 25rem at 0% 100%, #0891b233, transparent 60%)" }}
      />

      <section className="py-8 text-center">
        <p className="mb-3 inline-block rounded-full border border-white/10 bg-white/5 px-4 py-1 text-xs text-cyan-300">منصة علوم الطبيعة والحياة · 2 ثانوي علوم تجريبية</p>
        <h1 className="text-4xl font-extrabold leading-tight sm:text-6xl">
          تعلّم الأحياء <span className="bg-gradient-to-l from-cyan-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">بالغوص والتجربة</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl leading-8 text-slate-300">
          {TOTAL_MODULES} وحدات، {TOTAL_LEVELS} مستوى غوص، أكثر من {getAllKeywords().length} مصطلحاً علمياً رسمياً، وأستاذ ذكي يرافقك في كل خطوة.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/atlas" className="rounded-2xl bg-gradient-to-l from-violet-500 to-cyan-400 px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110">
            جرّب الأطلس التفاعلي
          </Link>
          <Link href="/teacher" className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-bold transition hover:bg-white/10">
            اسأل الأستاذ
          </Link>
        </div>
      </section>

      <section className="mt-6 grid gap-5 sm:grid-cols-2">
        {features.map((f) => (
          <Link key={f.href} href={f.href} className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] p-6 transition hover:-translate-y-1 hover:border-white/30">
            <div aria-hidden className="absolute -left-10 -top-10 h-36 w-36 rounded-full opacity-30 blur-3xl transition group-hover:opacity-60" style={{ background: f.color }} />
            <div className="relative">
              <span className="text-4xl">{f.icon}</span>
              <h2 className="mt-3 text-xl font-bold">{f.title}</h2>
              <p className="mt-2 text-sm leading-7 text-slate-300">{f.text}</p>
            </div>
          </Link>
        ))}
      </section>

      <section className="mt-12">
        <h2 className="mb-4 text-lg font-bold">الوحدات الست</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {curriculumModules.map((m) => (
            <Link
              key={m.id}
              href="/lessons"
              className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.07]"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl text-2xl" style={{ background: `${m.theme.primary}33` }}>
                {m.icon}
              </span>
              <span>
                <span className="block font-bold">{m.title}</span>
                <span className="text-xs text-slate-400">{m.domain}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}