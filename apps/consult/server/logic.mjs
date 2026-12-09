export const EFFECTS = {
  forehead: "subtly soften horizontal forehead lines and slightly relax the forehead",
  glabella: "subtly soften frown lines between the brows",
  crows: "subtly soften crow's feet at the outer eye corners",
  tear: "subtly soften under-eye hollows, very modestly",
  nasolabial: "subtly soften nasolabial folds",
  cheek: "subtly add a little midface cheek volume",
  temple: "subtly fill the temples",
  "nose-radix": "subtly raise and fill the nasal radix",
  "nose-dorsum": "subtly straighten and slightly raise the nasal dorsum",
  "nose-tip": "subtly refine and slightly project the nasal tip",
  lips: "make the lips slightly fuller while keeping them natural",
  chin: "slightly increase chin projection",
  jawline: "slightly clean up jawline definition",
  masseter: "slightly slim the masseter and lower face width",
  "cheek-biostim": "subtly add a little midface cheek volume",
  "temple-biostim": "subtly fill the temples",
};

const hits = new Map();

export function resolveProvider(env = process.env) {
  const requested = String(env.IMAGE_PROVIDER || "openai").toLowerCase();
  const provider = requested === "gemini" ? "gemini" : "openai";
  const model = env.IMAGE_MODEL || (provider === "gemini" ? "gemini-2.5-flash-image" : "gpt-image-1");
  let apiKey = env.IMAGE_API_KEY || "";
  if (!apiKey && provider === "gemini") apiKey = env.GEMINI_API_KEY || "";
  if (!apiKey && provider === "openai") apiKey = env.OPENAI_API_KEY || "";
  return { provider, model, apiKey, configured: Boolean(apiKey) };
}

export function buildPrompt(plan, view) {
  const lines = [];
  for (const item of plan || []) {
    const effect = EFFECTS[item?.id];
    if (!effect) continue;
    const dose = Number(item.dose);
    const unit = String(item.unit || "").replace(/[^\w.%]/g, "").slice(0, 8);
    const amount = Number.isFinite(dose) ? ` Reference amount ${dose} ${unit}.` : "";
    lines.push(`- ${effect}.${amount}`);
  }
  const unique = [...new Set(lines)].slice(0, 20);
  if (!unique.length) return "";
  return [
    `Edit this ${view === "side" ? "profile" : "front"} clinical portrait as a subtle physician-consultation simulation.`,
    "Keep the same person, identity, age, skin tone, lighting, background, pose, clothing, and framing.",
    "Do not add text, labels, makeup, jewelry, or plastic beauty-filter skin.",
    "Apply only these modest changes:",
    ...unique,
    "Photorealistic and understated.",
  ].join("\n");
}

export function rateLimited(ip, limit = 12) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export function safeMessage(text) {
  return String(text || "")
    .replace(/sk-[A-Za-z0-9_-]+/g, "[key]")
    .replace(/AIza[0-9A-Za-z_-]+/g, "[key]")
    .slice(0, 300);
}

export async function editWithProvider({ provider, model, apiKey, bytes, mime, prompt }) {
  if (provider === "gemini") return editGemini({ model, apiKey, bytes, mime, prompt });
  return editOpenAI({ model, apiKey, bytes, mime, prompt });
}

async function editOpenAI({ model, apiKey, bytes, mime, prompt }) {
  const form = new FormData();
  form.set("model", model);
  form.set("prompt", prompt);
  form.set("size", "1024x1024");
  form.set("image", new Blob([bytes], { type: mime || "image/jpeg" }), "photo.jpg");
  const response = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(90000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(safeMessage(data?.error?.message || `OpenAI ${response.status}`));
  }
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI 沒有回傳影像");
  return { mime: "image/png", buffer: Buffer.from(b64, "base64") };
}

async function editGemini({ model, apiKey, bytes, mime, prompt }) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mime || "image/jpeg", data: Buffer.from(bytes).toString("base64") } },
          ],
        },
      ],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    }),
    signal: AbortSignal.timeout(90000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(safeMessage(data?.error?.message || `Gemini ${response.status}`));
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data;
    if (inline?.data) return { mime: inline.mimeType || inline.mime_type || "image/png", buffer: Buffer.from(inline.data, "base64") };
  }
  throw new Error("Gemini 沒有回傳影像");
}
