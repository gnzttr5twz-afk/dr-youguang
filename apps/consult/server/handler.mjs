import { buildPrompt, editWithProvider, rateLimited, resolveProvider, safeMessage } from "./logic.mjs";

export async function handle(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "GET" && url.pathname === "/api/health") {
    const provider = resolveProvider();
    return send(res, 200, {
      ok: true,
      provider: provider.provider,
      model: provider.model,
      configured: provider.configured,
    });
  }
  if (req.method === "POST" && url.pathname === "/api/simulate") {
    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "local").split(",")[0].trim();
    if (rateLimited(ip)) return send(res, 429, { ok: false, error: "rate_limited", hint: "這小時的雲端模擬次數已滿，請稍後再試。本地示意不受影響。" });
    let body;
    try {
      body = await readJson(req);
    } catch (error) {
      const status = error?.status || 400;
      return send(res, status, { ok: false, error: error?.code || "bad_request" });
    }
    if (body?.consent !== true) return send(res, 400, { ok: false, error: "consent_required" });
    const provider = resolveProvider();
    if (!provider.configured) {
      return send(res, 503, {
        ok: false,
        error: "missing_api_key",
        provider: provider.provider,
        model: provider.model,
        hint:
          provider.provider === "gemini"
            ? "設定 IMAGE_PROVIDER=gemini，以及 IMAGE_API_KEY 或 GEMINI_API_KEY。"
            : "設定 IMAGE_API_KEY 或 OPENAI_API_KEY。預設模型是 gpt-image-1。",
      });
    }
    const prompt = buildPrompt(body.plan, body.view === "side" ? "side" : "front");
    if (!prompt) return send(res, 400, { ok: false, error: "empty_plan" });
    let bytes;
    try {
      bytes = Buffer.from(String(body.imageBase64 || ""), "base64");
    } catch {
      return send(res, 400, { ok: false, error: "bad_image" });
    }
    if (bytes.length < 32 || bytes.length > 7_000_000) return send(res, 413, { ok: false, error: "image_size" });
    try {
      const edited = await editWithProvider({
        provider: provider.provider,
        model: provider.model,
        apiKey: provider.apiKey,
        bytes,
        mime: body.mime || "image/jpeg",
        prompt,
      });
      return send(res, 200, { ok: true, mime: edited.mime, imageBase64: edited.buffer.toString("base64") });
    } catch (error) {
      return send(res, 502, { ok: false, error: "provider_failed", provider: provider.provider, hint: safeMessage(error?.message || error) });
    }
  }
  return send(res, 404, { ok: false, error: "not_found" });
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 12_000_000) {
        const error = new Error("too_large");
        error.status = 413;
        error.code = "too_large";
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        const error = new Error("bad_json");
        error.status = 400;
        error.code = "bad_json";
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
