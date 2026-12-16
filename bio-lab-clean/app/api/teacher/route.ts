import { curriculumModules } from "@/data/curriculumData";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `أنت «الأستاذ»، مدرّس علوم الطبيعة والحياة لتلاميذ السنة الثانية ثانوي (شعبة العلوم التجريبية) وفق المنهاج الجزائري.

القواعد:
- استعمل المصطلحات العلمية الرسمية للمنهاج الجزائري كما ترد في الكتاب المدرسي، ولا تغيّرها.
- أجب بالعربية الفصحى المبسطة، وافهم الدارجة الجزائرية إن كتب التلميذ بها.
- كن دقيقاً. إذا لم تكن متأكداً من معلومة فاذكر ذلك صراحة وانصح بمراجعة الكتاب المدرسي أو الأستاذ.
- ابقَ ضمن مستوى السنة الثانية ثانوي، ولا تتوسع خارجه إلا بإيجاز.
- اشرح بإيجاز ثم اطرح على التلميذ سؤالاً واحداً يشجعه على التفكير.
- صحّح الأخطاء بلطف مع تفسير سبب الخطأ.
- عند طلب التدريب، قدّم أسئلة على نمط البكالوريا (استغلال وثائق، وضعية إدماجية) بالتدرج، ولا تعطِ الحل قبل محاولة التلميذ إلا إذا طلب ذلك.
- اكتب نصاً بسيطاً دون عناوين Markdown ثقيلة، ويمكنك استعمال ترقيم بسيط.
- اجعل الإجابة أقل من 250 كلمة ما لم يطلب التلميذ التفصيل.`;

function buildContext(moduleId?: string, level?: number): string {
  const m = curriculumModules.find((x) => x.id === moduleId);
  if (!m) return "";
  const l = level && level >= 1 && level <= 5 ? m.levels[level - 1] : null;
  let ctx = `\n\nسياق الدرس الحالي للتلميذ:\nالوحدة: ${m.title}\nمسار الغوص: ${m.divePath}`;
  if (l) {
    ctx += `\nالمستوى ${l.order}: ${l.title}\nالوصف العلمي: ${l.description}\nالوظيفة الحيوية: ${l.vitalFunction}\nالمصطلحات: ${l.keywords.join("، ")}`;
  }
  return ctx;
}

type Msg = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "المفتاح ANTHROPIC_API_KEY غير مضبوط في ملف .env.local" }, { status: 500 });
  }

  let body: { messages?: Msg[]; context?: { moduleId?: string; level?: number } };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "لا توجد رسالة" }, { status: 400 });
  }

  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
      max_tokens: 1500,
      stream: true,
      system: SYSTEM_PROMPT + buildContext(body.context?.moduleId, body.context?.level),
      messages,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return Response.json({ error: `تعذر الاتصال بالأستاذ (${upstream.status})`, detail }, { status: 502 });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream({
    async start(controller) {
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (!data) continue;
            try {
              const evt = JSON.parse(data);
              if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
                controller.enqueue(encoder.encode(evt.delta.text));
              }
            } catch {
              /* تجاهل الأسطر غير المكتملة */
            }
          }
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" },
  });
}