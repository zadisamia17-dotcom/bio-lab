"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "الرئيسية", icon: "🏠" },
  { href: "/lab", label: "مختبر الغوص", icon: "🔬" },
  { href: "/atlas", label: "الأطلس التفاعلي", icon: "🧩" },
  { href: "/lessons", label: "الدروس", icon: "📚" },
  { href: "/teacher", label: "الأستاذ الذكي", icon: "🎓" },
];

const soon = [
  { label: "الاختبارات", icon: "📝" },
  { label: "بطاقات المراجعة", icon: "🃏" },
  { label: "بنك البكالوريا", icon: "🏛️" },
  { label: "الإنجازات", icon: "🏆" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      {/* الشريط الجانبي (حاسوب) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-l border-white/10 bg-slate-950/90 p-4 backdrop-blur md:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 px-2 pt-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 text-xl shadow-lg">🔬</span>
          <span>
            <span className="block text-lg font-extrabold leading-none" dir="ltr">
              Bio-Lab 2AS
            </span>
            <span className="text-[11px] text-slate-400">علوم الطبيعة والحياة</span>
          </span>
        </Link>

        <nav className="space-y-1">
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isActive(it.href) ? "bg-violet-500/20 text-white ring-1 ring-violet-400/40" : "text-slate-300 hover:bg-white/5"
              }`}
            >
              <span className="text-lg">{it.icon}</span>
              {it.label}
            </Link>
          ))}
        </nav>

        <p className="mb-2 mt-8 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">قريباً</p>
        <div className="space-y-1">
          {soon.map((it) => (
            <div key={it.label} className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-500">
              <span className="text-lg opacity-60">{it.icon}</span>
              {it.label}
              <span className="mr-auto rounded-full bg-white/5 px-2 py-0.5 text-[10px]">قريباً</span>
            </div>
          ))}
        </div>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-6 text-slate-400">
          السنة الثانية ثانوي
          <br />
          شعبة العلوم التجريبية
        </div>
      </aside>

      {/* شريط سفلي (هاتف) */}
      <nav className="fixed inset-x-0 bottom-0 z-50 flex justify-around border-t border-white/10 bg-slate-950/95 px-2 py-2 backdrop-blur md:hidden">
        {items.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] ${isActive(it.href) ? "text-violet-300" : "text-slate-400"}`}
          >
            <span className="text-xl">{it.icon}</span>
            {it.label}
          </Link>
        ))}
      </nav>
    </>
  );
}