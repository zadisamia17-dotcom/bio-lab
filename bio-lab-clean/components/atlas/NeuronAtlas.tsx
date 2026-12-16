"use client";

import InteractiveDiagram, { type DiagramPart } from "./InteractiveDiagram";

/* ---------------- الرسم الرئيسي للعصبون ---------------- */

const base = (
  <g>
    <defs>
      <radialGradient id="somaG" cx="0.4" cy="0.35" r="0.8">
        <stop offset="0" stopColor="#ddd6fe" />
        <stop offset="1" stopColor="#6d28d9" />
      </radialGradient>
      <linearGradient id="myel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fde68a" />
        <stop offset="1" stopColor="#d97706" />
      </linearGradient>
      <filter id="glowN">
        <feGaussianBlur stdDeviation="4" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* الاستطالات الهيولية */}
    <g stroke="#a78bfa" strokeWidth="6" strokeLinecap="round" fill="none">
      <path d="M112 160 C80 140 60 120 38 96" />
      <path d="M60 120 C50 112 40 112 22 118" />
      <path d="M48 106 C46 92 40 82 34 70" />
      <path d="M108 190 C80 210 60 230 36 250" />
      <path d="M62 228 C52 236 40 238 22 232" />
      <path d="M100 176 C70 180 48 178 18 170" />
    </g>

    {/* الجسم الخلوي والنواة */}
    <ellipse cx="140" cy="180" rx="46" ry="42" fill="url(#somaG)" stroke="#c4b5fd" strokeWidth="3" />
    <circle cx="145" cy="178" r="17" fill="#312e81" />
    <circle cx="150" cy="173" r="5" fill="#f472b6" />

    {/* المحور */}
    <path d="M186 180 L560 180" stroke="#a78bfa" strokeWidth="6" />

    {/* غمد النخاعين */}
    {[220, 338, 456].map((x) => (
      <rect key={x} x={x} y="162" width="100" height="36" rx="16" fill="url(#myel)" stroke="#92400e" strokeWidth="2.5" />
    ))}

    {/* النهايات المحورية */}
    <g stroke="#a78bfa" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M560 180 C585 170 600 140 620 124" />
      <path d="M560 180 L652 180" />
      <path d="M560 180 C585 190 600 220 620 236" />
    </g>
    {[
      [620, 124],
      [652, 180],
      [620, 236],
    ].map(([cx, cy]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="14" fill="#fb923c" stroke="#fff" strokeWidth="2" />
    ))}

    {/* سهم الاتجاه */}
    <path d="M200 300 L520 300" stroke="#64748b" strokeWidth="2" strokeDasharray="6 6" />
    <path d="M520 300 l-10 -6 v12 z" fill="#64748b" />
    <text x="360" y="325" textAnchor="middle" fontSize="13" fill="#94a3b8">
      اتجاه انتشار الرسالة العصبية
    </text>

    {/* سيالة متحركة */}
    <circle cy="180" r="9" fill="#facc15" filter="url(#glowN)" pointerEvents="none">
      <animate attributeName="cx" from="190" to="560" dur="3.5s" repeatCount="indefinite" />
      <animate attributeName="opacity" values="0;1;1;0" dur="3.5s" repeatCount="indefinite" />
    </circle>
  </g>
);

/* ---------------- الرسمات المفصلة ---------------- */

const nissl: [number, number][] = [
  [58, 70],
  [78, 150],
  [96, 44],
  [232, 62],
  [244, 140],
  [212, 172],
  [100, 172],
  [198, 30],
];

const SomaDetail = (
  <g>
    <ellipse cx="150" cy="110" rx="125" ry="95" fill="#4c1d95" fillOpacity="0.28" stroke="#a78bfa" strokeWidth="3" />
    <circle cx="150" cy="105" r="46" fill="#1e1b4b" stroke="#818cf8" strokeWidth="3" />
    <circle cx="150" cy="105" r="46" fill="none" stroke="#c7d2fe" strokeWidth="1.5" strokeDasharray="2 6" />
    <circle cx="160" cy="97" r="13" fill="#f472b6" />
    {nissl.map(([x, y]) => (
      <path key={`${x}${y}`} d={`M${x} ${y} h16 M${x} ${y + 6} h16 M${x} ${y + 12} h16`} stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
    ))}
    {[
      [70, 105],
      [232, 108],
    ].map(([x, y]) => (
      <g key={`m${x}`}>
        <ellipse cx={x} cy={y} rx="20" ry="10" fill="#fb7185" fillOpacity="0.5" stroke="#fb7185" strokeWidth="2" />
        <path d={`M${x - 14} ${y} q4 -6 8 0 t8 0 t8 0`} stroke="#fff" strokeWidth="1.5" fill="none" />
      </g>
    ))}
    <text x="150" y="168" textAnchor="middle" fontSize="12" fill="#e0e7ff">
      النواة
    </text>
    <text x="150" y="212" textAnchor="middle" fontSize="11" fill="#fbbf24">
      أجسام نيسل · ميتوكوندريات
    </text>
  </g>
);

const spines: [number, number, number, number][] = [
  [60, 176, -16, -20],
  [100, 148, -18, -16],
  [168, 80, 16, -18],
  [204, 46, 18, -14],
  [158, 138, 18, 12],
];

const DendriteDetail = (
  <g>
    <path d="M10 205 C70 175 110 135 140 105 C160 85 190 65 222 30" stroke="#a78bfa" strokeWidth="14" fill="none" strokeLinecap="round" />
    <path d="M140 105 C150 135 170 155 205 170" stroke="#a78bfa" strokeWidth="10" fill="none" strokeLinecap="round" />
    {spines.map(([x, y, dx, dy]) => (
      <g key={`${x}${y}`}>
        <line x1={x} y1={y} x2={x + dx} y2={y + dy} stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" />
        <circle cx={x + dx} cy={y + dy} r="6" fill="#c4b5fd" />
        <circle cx={x + dx * 2} cy={y + dy * 2} r="11" fill="#fb923c" stroke="#fff" strokeWidth="1.5" />
        <circle cx={x + dx * 2} cy={y + dy * 2} r="3" fill="#fde68a" />
      </g>
    ))}
    <text x="150" y="212" textAnchor="middle" fontSize="12" fill="#94a3b8">
      أشواك شجيرية تستقبل المشابك
    </text>
  </g>
);

const AxonDetail = (
  <g>
    <rect x="10" y="32" width="280" height="62" rx="12" fill="#4c1d95" fillOpacity="0.3" stroke="#a78bfa" strokeWidth="3" />
    {[40, 100, 160, 220].map((x) => (
      <g key={x}>
        <rect x={x} y="24" width="14" height="16" rx="3" fill="#34d399" />
        <rect x={x + 30} y="86" width="14" height="16" rx="3" fill="#f472b6" />
      </g>
    ))}
    <text x="80" y="16" textAnchor="middle" fontSize="11" fill="#34d399">
      قنوات +Na⁺ مرتبطة بالفولطية
    </text>
    <text x="200" y="118" textAnchor="middle" fontSize="11" fill="#f472b6">
      قنوات +K⁺
    </text>
    <line x1="30" y1="130" x2="30" y2="208" stroke="#64748b" />
    <line x1="30" y1="188" x2="288" y2="188" stroke="#475569" strokeDasharray="4 4" />
    <path d="M30 188 L72 188 C84 188 90 138 106 138 C124 138 128 195 148 201 C162 205 172 192 192 188 L288 188" fill="none" stroke="#facc15" strokeWidth="3" />
    <text x="14" y="141" textAnchor="middle" fontSize="9" fill="#cbd5e1">
      +30
    </text>
    <text x="14" y="191" textAnchor="middle" fontSize="9" fill="#cbd5e1">
      -70
    </text>
    <text x="160" y="216" textAnchor="middle" fontSize="11" fill="#facc15">
      كمون العمل (mV)
    </text>
  </g>
);

const MyelinDetail = (
  <g>
    <g transform="translate(130 110)">
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} r={38 + i * 6} fill="none" stroke={i % 2 ? "#f59e0b" : "#fde68a"} strokeWidth="5" opacity="0.92" />
      ))}
      <circle r="34" fill="#7c3aed" stroke="#c4b5fd" strokeWidth="3" />
      <text y="4" textAnchor="middle" fontSize="12" fill="#fff">
        المحور
      </text>
    </g>
    <ellipse cx="246" cy="54" rx="22" ry="14" fill="#92400e" stroke="#fbbf24" strokeWidth="2" />
    <text x="246" y="32" textAnchor="middle" fontSize="10" fill="#fde68a">
      نواة خلية شوان
    </text>
    <text x="252" y="190" textAnchor="middle" fontSize="11" fill="#fde68a">
      طبقات النخاعين
    </text>
  </g>
);

const NodeDetail = (
  <g>
    <defs>
      <marker id="arrNode" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M0 0 L10 5 L0 10 z" fill="#facc15" />
      </marker>
    </defs>
    <rect x="10" y="88" width="280" height="50" fill="#4c1d95" fillOpacity="0.3" stroke="#a78bfa" strokeWidth="3" />
    {[10, 195].map((x) => (
      <g key={x}>
        <rect x={x} y="58" width="95" height="30" rx="10" fill="#f59e0b" stroke="#92400e" strokeWidth="2" />
        <rect x={x} y="138" width="95" height="30" rx="10" fill="#f59e0b" stroke="#92400e" strokeWidth="2" />
      </g>
    ))}
    {Array.from({ length: 8 }, (_, i) => (
      <g key={i}>
        <rect x={113 + i * 10} y="82" width="6" height="12" fill="#34d399" />
        <rect x={113 + i * 10} y="132" width="6" height="12" fill="#34d399" />
      </g>
    ))}
    <path d="M150 52 L150 80" stroke="#34d399" strokeWidth="3" markerEnd="url(#arrNode)" />
    <text x="176" y="62" fontSize="11" fill="#34d399" textAnchor="middle">
      +Na⁺
    </text>
    <path d="M58 98 Q150 8 242 98" fill="none" stroke="#facc15" strokeWidth="2.5" strokeDasharray="6 5" markerEnd="url(#arrNode)" />
    <text x="150" y="26" textAnchor="middle" fontSize="11" fill="#facc15">
      انتشار قفزي
    </text>
    <text x="150" y="192" textAnchor="middle" fontSize="12" fill="#e2e8f0">
      عقدة رانفييه
    </text>
  </g>
);

const vesicles: [number, number][] = [
  [70, 52],
  [105, 78],
  [140, 46],
  [180, 82],
  [215, 52],
  [240, 88],
  [90, 104],
  [160, 108],
];

const TerminalDetail = (
  <g>
    <path d="M30 14 H270 V122 Q270 142 250 142 H50 Q30 142 30 122 Z" fill="#7c2d12" fillOpacity="0.4" stroke="#fb923c" strokeWidth="3" />
    {vesicles.map(([x, y]) => (
      <g key={`${x}${y}`}>
        <circle cx={x} cy={y} r="11" fill="#fde68a" stroke="#f59e0b" strokeWidth="2" />
        <circle cx={x - 3} cy={y - 2} r="2" fill="#7c2d12" />
        <circle cx={x + 3} cy={y + 2} r="2" fill="#7c2d12" />
        <circle cx={x + 3} cy={y - 3} r="2" fill="#7c2d12" />
      </g>
    ))}
    <ellipse cx="248" cy="122" rx="14" ry="9" fill="#fb7185" fillOpacity="0.5" stroke="#fb7185" strokeWidth="2" />
    <rect x="30" y="148" width="240" height="26" fill="#0b1220" />
    <text x="150" y="165" textAnchor="middle" fontSize="11" fill="#94a3b8">
      الشق المشبكي
    </text>
    <path d="M30 178 H270" stroke="#38bdf8" strokeWidth="6" />
    {[70, 150, 230].map((x) => (
      <rect key={x} x={x - 11} y="174" width="22" height="14" rx="3" fill="#38bdf8" />
    ))}
    <text x="150" y="208" textAnchor="middle" fontSize="11" fill="#7dd3fc">
      الغشاء بعد المشبكي
    </text>
  </g>
);

/* ---------------- الأجزاء التفاعلية ---------------- */

const parts: DiagramPart[] = [
  {
    id: "soma",
    label: "الجسم الخلوي",
    x: 120,
    y: 208,
    summary: "المنطقة التي تضم النواة وأغلب العضيات، وهي مركز التركيب الحيوي للعصبون ومنطقة دمج الرسائل المستقبلة.",
    facts: [
      "تحتوي الهيولى على شبكة هيولية فعالة وفيرة (أجسام نيسل) لتركيب البروتينات، وميتوكوندريات وجهاز غولجي.",
      "تتجمع فيه التأثيرات المنبهة والمثبطة الواردة من الشجيرات والمشابك (الجمع الزماني والفضائي).",
      "ينطلق كمون العمل من منطقة مخروط المنشأ عند بلوغ عتبة زوال الاستقطاب.",
    ],
    detail: SomaDetail,
  },
  {
    id: "dendrites",
    label: "الاستطالات الهيولية (الشجيرات)",
    x: 38,
    y: 98,
    summary: "تفرعات قصيرة كثيرة تتصل بنهايات عصبونات أخرى عبر مشابك، وتستقبل الرسائل العصبية الواردة.",
    facts: [
      "تحمل أغشيتها مستقبلات غشائية نوعية للمبلغات العصبية.",
      "كثرتها تزيد سطح الاستقبال وعدد المشابك الممكنة.",
      "تولّد كمونات بعد مشبكية منبهة (PPSE) أو مثبطة (PPSI) تنتشر نحو الجسم الخلوي.",
    ],
    detail: DendriteDetail,
  },
  {
    id: "axon",
    label: "المحور الأسطواني",
    x: 202,
    y: 180,
    summary: "استطالة طويلة وحيدة تحمل الرسالة العصبية من الجسم الخلوي إلى النهايات المحورية على شكل سلسلة من كمونات العمل.",
    facts: [
      "كمون الراحة ≈ -70 mV، وكمون العمل يبلغ نحو +30 mV.",
      "زوال الاستقطاب يرتبط بدخول +Na⁺ عبر قنوات مرتبطة بالفولطية، وعودة الاستقطاب بخروج +K⁺.",
      "الرسالة العصبية مرمّزة بتواتر كمونات العمل لا بسعتها.",
    ],
    detail: AxonDetail,
  },
  {
    id: "myelin",
    label: "غمد النخاعين وخلية شوان",
    x: 270,
    y: 146,
    summary: "غمد عازل غني بالدسم تشكله خلايا شوان بالتفاف حول المحور، يزيد سرعة انتشار الرسالة العصبية.",
    facts: [
      "تلتف خلية شوان عدة لفات حول المحور مكونة طبقات من النخاعين.",
      "يعزل الغمد الغشاء فلا يتم تبادل الأيونات إلا عند عقد رانفييه.",
      "تضرر النخاعين يبطئ الرسالة العصبية كما في مرض التصلب اللويحي.",
    ],
    detail: MyelinDetail,
  },
  {
    id: "node",
    label: "عقدة رانفييه",
    x: 329,
    y: 180,
    summary: "منطقة عارية من النخاعين بين غمدين متتاليين، تتركز فيها قنوات +Na⁺ المرتبطة بالفولطية.",
    facts: [
      "لا يتولد كمون العمل إلا عند العقد.",
      "ينتشر كمون العمل من عقدة إلى أخرى بشكل قفزي، فتزداد السرعة (حتى 100 م/ثا).",
      "في الألياف غير النخاعينية يكون الانتشار متصلاً وأبطأ.",
    ],
    detail: NodeDetail,
  },
  {
    id: "terminal",
    label: "النهايات المحورية",
    x: 652,
    y: 180,
    summary: "تفرعات تنتهي بانتفاخات تحتوي على حويصلات مشبكية مملوءة بالمبلغ العصبي، وتشكل الجزء قبل المشبكي من المشبك.",
    facts: [
      "تحتوي الانتفاخات على ميتوكوندريات تؤمّن الطاقة اللازمة.",
      "يؤدي وصول كمون العمل إلى فتح قنوات +Ca²⁺ وتحرير المبلغ بالإطراح الخلوي.",
      "تأمل الشق المشبكي في تبويب «محاكاة المشبك».",
    ],
    detail: TerminalDetail,
  },
];

export default function NeuronAtlas() {
  return <InteractiveDiagram viewBox="0 0 700 340" base={base} parts={parts} accent="#8b5cf6" />;
}