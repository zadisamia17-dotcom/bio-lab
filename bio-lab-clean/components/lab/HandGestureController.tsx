"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from "@mediapipe/tasks-vision";

/* ============================================================
 * الحالة المشتركة بين المتحكم والمسرح ثلاثي الأبعاد
 * rotX / rotY: تراكم دوراني يستهلكه المسرح في كل إطار ثم يصفّره
 * ============================================================ */
export interface GestureState {
  rotX: number;
  rotY: number;
  handPresent: boolean;
  pinch: number;
}

interface Props {
  gestureRef: MutableRefObject<GestureState>;
  onDive: () => void;
  onBack: () => void;
  className?: string;
}

type Status = "off" | "loading" | "on" | "error";

/* ---------------- ثوابت قابلة للضبط ---------------- */
// يجب أن يطابق إصدار الحزمة المثبتة: npm i @mediapipe/tasks-vision@0.10.14
const MP_VERSION = "0.10.14";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const SPREAD_ON = 1.3; // نسبة (إبهام-سبابة / طول الكف) لاعتبار اليد "مباعدة"
const SPREAD_OFF = 1.0;
const PINCH_ON = 0.28; // ضم الإبهام والسبابة
const PINCH_OFF = 0.45;
const STABLE_FRAMES = 3; // عدد الإطارات المتتالية لتأكيد الإيماءة
const COOLDOWN_MS = 1300; // أدنى فاصل بين إيماءتين
const WARMUP_MS = 700; // تجاهل الإيماءات بعد ظهور اليد مباشرة
const ROT_GAIN_Y = 6.5;
const ROT_GAIN_X = 5;
const DEADZONE = 0.0018;
const DETECT_INTERVAL_MS = 33; // ≈ 30 إطاراً في الثانية

/* ---------------- محمّل النموذج (مرة واحدة) ---------------- */
let landmarkerPromise: Promise<HandLandmarker> | null = null;

function getLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      const make = (delegate: "GPU" | "CPU") =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU"); // بعض أجهزة iOS/Android لا تدعم GPU delegate
      }
    })().catch((e) => {
      landmarkerPromise = null;
      throw e;
    });
  }
  return landmarkerPromise;
}

/* ---------------- تحليل اليد ---------------- */
const dist = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot(a.x - b.x, a.y - b.y);

function analyze(lm: NormalizedLandmark[]) {
  const palm = dist(lm[0], lm[9]) || 1e-6;
  const pinchRatio = dist(lm[4], lm[8]) / palm;
  // إصبع ممدود إذا كان طرفه أبعد عن الرسغ من مفصله الأوسط
  const pairs: [number, number][] = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  let extended = 0;
  for (const [tip, pip] of pairs) if (dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]) * 1.05) extended++;
  const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
  const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;
  return { pinchRatio, extended, cx, cy };
}

function describeError(e: unknown): string {
  const err = e as { name?: string; message?: string };
  if (err?.message === "INSECURE") return "الكاميرا تتطلب اتصالاً آمناً (HTTPS). على الهاتف استعمل رابطاً يبدأ بـ https.";
  if (err?.message === "UNSUPPORTED") return "هذا المتصفح لا يدعم الوصول إلى الكاميرا.";
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "تم رفض إذن الكاميرا. فعّله من إعدادات المتصفح ثم أعد المحاولة.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "لم يتم العثور على كاميرا أمامية في هذا الجهاز.";
    case "NotReadableError":
      return "الكاميرا مستعملة من تطبيق آخر. أغلقه ثم أعد المحاولة.";
    default:
      return "تعذّر تحميل نموذج تتبع اليد. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.";
  }
}

const freshMachine = () => ({
  present: false,
  appearedAt: 0,
  cx: 0,
  cy: 0,
  open: false,
  closed: false,
  openFrames: 0,
  closeFrames: 0,
  lastEvent: 0,
});

/* ============================================================
 * المكوّن
 * ============================================================ */
export default function HandGestureController({ gestureRef, onDive, onBack, className = "" }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const runRef = useRef(false);
  const statusRef = useRef<Status>("off");
  const lastRef = useRef({ at: 0, videoTime: -1 });
  const sm = useRef(freshMachine());
  const labelRef = useRef("");
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diveRef = useRef(onDive);
  const backRef = useRef(onBack);

  const [status, setStatusState] = useState<Status>("off");
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [flash, setFlash] = useState<string | null>(null);

  const setStatus = useCallback((s: Status) => {
    statusRef.current = s;
    setStatusState(s);
  }, []);

  useEffect(() => {
    diveRef.current = onDive;
    backRef.current = onBack;
  }, [onDive, onBack]);

  const updateLabel = useCallback((next: string) => {
    if (labelRef.current !== next) {
      labelRef.current = next;
      setLabel(next);
    }
  }, []);

  const showFlash = useCallback((text: string) => {
    setFlash(text);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1000);
  }, []);

  /* ---------------- رسم شبكة اليد ---------------- */
  const draw = useCallback((lm: NormalizedLandmark[] | null, state: "idle" | "open" | "closed") => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    if (video.videoWidth && canvas.width !== video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!lm) return;
    const main = state === "open" ? "#4ade80" : state === "closed" ? "#fb7185" : "#22d3ee";
    ctx.lineWidth = Math.max(2, w / 200);
    ctx.lineCap = "round";
    ctx.strokeStyle = main;
    ctx.shadowColor = main;
    ctx.shadowBlur = 10;
    for (const c of HandLandmarker.HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[c.start].x * w, lm[c.start].y * h);
      ctx.lineTo(lm[c.end].x * w, lm[c.end].y * h);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, Math.max(2.5, w / 160), 0, Math.PI * 2);
      ctx.fill();
    }
    // خط الإبهام-السبابة
    ctx.strokeStyle = "#facc15";
    ctx.fillStyle = "#facc15";
    ctx.lineWidth = Math.max(3, w / 130);
    ctx.beginPath();
    ctx.moveTo(lm[4].x * w, lm[4].y * h);
    ctx.lineTo(lm[8].x * w, lm[8].y * h);
    ctx.stroke();
    for (const i of [4, 8]) {
      ctx.beginPath();
      ctx.arc(lm[i].x * w, lm[i].y * h, Math.max(5, w / 70), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }, []);

  /* ---------------- معالجة نتيجة كل إطار ---------------- */
  const processResult = useCallback(
    (lm: NormalizedLandmark[] | null, now: number) => {
      const g = gestureRef.current;
      const s = sm.current;

      if (!lm) {
        if (s.present) {
          sm.current = freshMachine();
          g.handPresent = false;
          g.pinch = 0;
          updateLabel("");
          if (meterRef.current) meterRef.current.style.width = "0%";
        }
        draw(null, "idle");
        return;
      }

      const a = analyze(lm);
      if (!s.present) {
        s.present = true;
        s.appearedAt = now;
        s.cx = a.cx;
        s.cy = a.cy;
      }
      g.handPresent = true;
      g.pinch = a.pinchRatio;
      if (meterRef.current) meterRef.current.style.width = `${Math.min(100, (a.pinchRatio / 2) * 100)}%`;

      const warm = now - s.appearedAt < WARMUP_MS;
      const canFire = !warm && now - s.lastEvent > COOLDOWN_MS;

      // --- مباعدة (غوص) ---
      const wantOpen = s.open ? a.pinchRatio > SPREAD_OFF : a.pinchRatio > SPREAD_ON;
      if (wantOpen) s.openFrames++;
      else {
        s.openFrames = 0;
        s.open = false;
      }
      if (!s.open && s.openFrames >= STABLE_FRAMES) {
        s.open = true;
        s.closed = false;
        if (canFire) {
          s.lastEvent = now;
          showFlash("🤏 مباعدة ← غوص");
          diveRef.current();
        }
      }

      // --- ضم / قبضة (رجوع) ---
      const isFist = a.extended <= 1;
      const wantClosed = s.closed ? a.pinchRatio < PINCH_OFF || a.extended <= 2 : a.pinchRatio < PINCH_ON || isFist;
      if (wantClosed && !s.open) s.closeFrames++;
      else {
        s.closeFrames = 0;
        s.closed = false;
      }
      if (!s.closed && s.closeFrames >= STABLE_FRAMES) {
        s.closed = true;
        if (canFire) {
          s.lastEvent = now;
          showFlash("✊ ضم ← رجوع");
          backRef.current();
        }
      }

      // --- تدوير ---
      const nx = s.cx + (a.cx - s.cx) * 0.6;
      const ny = s.cy + (a.cy - s.cy) * 0.6;
      const dx = nx - s.cx;
      const dy = ny - s.cy;
      s.cx = nx;
      s.cy = ny;
      let moving = false;
      if (!s.open && !s.closed && !warm) {
        if (Math.abs(dx) > DEADZONE) {
          g.rotY += -dx * ROT_GAIN_Y; // الصورة معكوسة كالمرآة
          moving = true;
        }
        if (Math.abs(dy) > DEADZONE) {
          g.rotX += dy * ROT_GAIN_X;
          moving = true;
        }
      }

      const state = s.open ? "open" : s.closed ? "closed" : "idle";
      updateLabel(s.open ? "مباعدة" : s.closed ? "ضم" : moving ? "تدوير" : "جاهز");
      draw(lm, state);
    },
    [draw, gestureRef, showFlash, updateLabel]
  );

  /* ---------------- الإيقاف ---------------- */
  const stop = useCallback(() => {
    runRef.current = false;
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.srcObject = null;
    }
    const c = canvasRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    const g = gestureRef.current;
    g.handPresent = false;
    g.pinch = 0;
    g.rotX = 0;
    g.rotY = 0;
    sm.current = freshMachine();
    updateLabel("");
    setFlash(null);
    setStatus("off");
  }, [gestureRef, setStatus, updateLabel]);

  /* ---------------- التشغيل ---------------- */
  const start = useCallback(async () => {
    if (statusRef.current === "loading" || statusRef.current === "on") return;
    setError(null);
    setStatus("loading");
    try {
      if (!window.isSecureContext) throw new Error("INSECURE");
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("UNSUPPORTED");

      // نطلب الكاميرا أولاً وفي نفس لحظة نقر المستخدم (شرط iOS Safari)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) throw new Error("NOVIDEO");
      video.muted = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.srcObject = stream;
      await video.play();

      const landmarker = await getLandmarker();
      if (!streamRef.current) return; // أُوقف التشغيل أثناء تحميل النموذج

      runRef.current = true;
      setStatus("on");

      const tick = () => {
        if (!runRef.current) return;
        rafRef.current = requestAnimationFrame(tick);
        const v = videoRef.current;
        if (!v || v.readyState < 2) return;
        const now = performance.now();
        if (now - lastRef.current.at < DETECT_INTERVAL_MS) return;
        if (v.currentTime === lastRef.current.videoTime) return;
        lastRef.current.at = now;
        lastRef.current.videoTime = v.currentTime;
        try {
          const res = landmarker.detectForVideo(v, now);
          processResult(res.landmarks[0] ?? null, now);
        } catch {
          /* تجاهل إطاراً فاشلاً */
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      stop();
      setError(describeError(e));
      setStatus("error");
    }
  }, [processResult, setStatus, stop]);

  /* إيقاف عند مغادرة الصفحة أو إخفاء التبويب (توفير البطارية) */
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && statusRef.current !== "off") stop();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [stop]);

  const active = status === "on" || status === "loading";

  return (
    <div className={className} dir="rtl">
      <button
        type="button"
        onClick={active ? stop : start}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-bold backdrop-blur transition active:scale-95 md:text-sm ${
          active ? "border-rose-400/50 bg-rose-500/20 text-rose-100" : "border-cyan-300/50 bg-cyan-400/15 text-cyan-50 hover:bg-cyan-400/25"
        }`}
      >
        <span aria-hidden>{active ? "⏹" : "🖐"}</span>
        {status === "loading" ? "جارٍ التحميل..." : active ? "إيقاف الكاميرا" : "تشغيل التحكم بالإيماءات"}
      </button>

      {error && <p className="mt-2 rounded-xl border border-rose-400/40 bg-rose-950/80 p-2 text-[11px] leading-5 text-rose-100">⚠️ {error}</p>}

      <div className={`mt-2 ${active ? "" : "hidden"}`}>
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-cyan-300/40 bg-black shadow-[0_0_24px_rgba(34,211,238,0.25)]">
          <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full -scale-x-100 object-cover opacity-80" />
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          {status === "loading" && <div className="absolute inset-0 grid place-items-center bg-black/60 text-[11px] text-cyan-100">يجري تحميل نموذج تتبع اليد...</div>}
          {status === "on" && !label && <div className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-center text-[10px] text-slate-200">ضع يدك أمام الكاميرا</div>}
          {(flash || label) && status === "on" && (
            <div className="absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1 text-center text-[11px] font-bold text-cyan-200">{flash ?? label}</div>
          )}
        </div>
        {/* مقياس المباعدة */}
        <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div ref={meterRef} className="h-full w-0 rounded-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-[width] duration-100" />
          <span className="absolute inset-y-0 w-px bg-rose-300/80" style={{ right: `${100 - (PINCH_ON / 2) * 100}%` }} />
          <span className="absolute inset-y-0 w-px bg-emerald-300/80" style={{ right: `${100 - (SPREAD_ON / 2) * 100}%` }} />
        </div>
        <p className="mt-1 text-center text-[10px] leading-4 text-slate-400">✋ حرّك للتدوير · 🤏 باعد الإبهام والسبابة للغوص · ✊ اضمم للرجوع</p>
      </div>
    </div>
  );
}