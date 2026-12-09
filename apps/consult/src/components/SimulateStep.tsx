import { useEffect, useMemo, useState } from "react";
import { GROUPS } from "../config/groups";
import { canvasToBlob, imageToJpegBase64 } from "../lib/images";
import { doseScaleForRules, selectPoints } from "../lib/plan";
import { renderSimulation } from "../lib/warp";
import { useSession } from "../state/session";
import type { PhotoView } from "../types";

export function SimulateStep() {
  const session = useSession();
  const { state, setSim, setIntensity, setStep } = session;
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<PhotoView>(state.front ? "front" : "side");
  const [mode, setMode] = useState<"slider" | "split">("slider");
  const [pos, setPos] = useState(58);
  const [health, setHealth] = useState<{ ok?: boolean; provider?: string; model?: string; configured?: boolean } | null>(null);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");

  const selected = useMemo(
    () =>
      selectPoints({
        points: state.points,
        rules: state.rules,
        groups: state.groups,
        dismissed: state.dismissed,
        hasFront: Boolean(state.front),
        hasSide: Boolean(state.side),
      }),
    [state.points, state.rules, state.groups, state.dismissed, state.front, state.side],
  );

  const signature = [
    state.intensity,
    state.front?.url ?? "",
    state.side?.url ?? "",
    Object.entries(state.groups)
      .map(([key, value]) => `${key}:${value}`)
      .join(","),
    selected.visible.map((point) => `${point.id}:${point.x.toFixed(4)}:${point.y.toFixed(4)}:${point.dose}`).join(","),
  ].join("|");

  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setBusy(true);
        await new Promise((resolve) => window.setTimeout(resolve, 30));
        const scale = doseScaleForRules(state.rules, selected.counted);
        for (const target of ["front", "side"] as const) {
          const photo = state[target];
          if (!photo || cancel) continue;
          const reliable = photo.landmarkStatus === "ok" ? photo.landmarks : null;
          const nose = photo.manual.nose ?? reliable?.[1];
          const chin = photo.manual.chin ?? reliable?.[152];
          const anterior =
            target === "side" && nose && chin
              ? { x: Math.sign(nose.x - chin.x) || -1, y: 0 }
              : undefined;
          const canvas = renderSimulation({
            image: photo.image,
            points: selected.visible.filter((point) => point.view === target),
            landmarks: reliable,
            intensity: state.intensity,
            doseScale: scale,
            view: target,
            anterior,
          });
          const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
          if (cancel) return;
          setSim(target, URL.createObjectURL(blob), "local");
        }
        if (!cancel) setBusy(false);
      })();
    }, 60);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
    // setSim changes every render; signature already captures the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    fetch("/api/health")
      .then((response) => response.json())
      .then((data) => setHealth(data))
      .catch(() => setHealth({ ok: false }));
  }, []);

  const before = view === "front" ? state.front?.url : state.side?.url;
  const after = state.sims[view];
  const kind = state.simKind[view];

  async function runAi() {
    const photo = state[view];
    if (!photo || !cloudConsent) return;
    setAiBusy(true);
    setAiError("");
    try {
      const plan = Array.from(
        selected.counted.reduce((map, point) => {
          const current = map.get(point.ruleId) ?? { id: point.ruleId, dose: 0, unit: point.unit };
          current.dose = Math.round((current.dose + point.dose) * 100) / 100;
          map.set(point.ruleId, current);
          return map;
        }, new Map<string, { id: string; dose: number; unit: string }>()),
      ).map(([, item]) => item);
      const response = await fetch("/api/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          consent: true,
          view,
          mime: "image/jpeg",
          imageBase64: await imageToJpegBase64(photo.image),
          plan,
        }),
      });
      const data = await response.json();
      if (!data.ok) throw new Error(data.hint || "雲端模擬沒有完成");
      const binary = atob(data.imageBase64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
      setSim(view, URL.createObjectURL(new Blob([bytes], { type: data.mime || "image/png" })), "ai");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "雲端模擬失敗");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <section className="panel">
      <div className="section-head">
        <h1>模擬示意</h1>
        <p>本地示意用特徵點做位移與淡化，不需要金鑰。它不是治療結果。</p>
      </div>
      <div className="row-actions">
        {state.front ? (
          <button type="button" className={view === "front" ? "primary" : ""} onClick={() => setView("front")}>
            正面
          </button>
        ) : null}
        {state.side ? (
          <button type="button" className={view === "side" ? "primary" : ""} onClick={() => setView("side")}>
            側面
          </button>
        ) : null}
        <button type="button" className={mode === "slider" ? "primary" : ""} onClick={() => setMode("slider")}>
          滑桿比較
        </button>
        <button type="button" className={mode === "split" ? "primary" : ""} onClick={() => setMode("split")}>
          左右並排
        </button>
      </div>
      <label className="intensity">
        示意強度 {Math.round(state.intensity * 100)}%
        <input type="range" min={0.35} max={1.15} step={0.05} value={state.intensity} onChange={(event) => setIntensity(Number(event.target.value))} />
      </label>
      {busy ? <p className="status">正在產生本地示意…</p> : null}
      {before && after ? (
        mode === "slider" ? (
          <div className="ba" data-testid="sim-compare">
            <img src={after} alt="模擬後" data-testid="sim-after" />
            <img src={before} alt="諮詢前" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
            <i style={{ left: `${pos}%` }} />
            <input aria-label="前後比較位置" type="range" min={0} max={100} value={pos} onChange={(event) => setPos(Number(event.target.value))} />
            <strong className="sim-badge">模擬示意，非實際結果</strong>
          </div>
        ) : (
          <div className="sbs">
            <figure>
              <img src={before} alt="諮詢前" />
              <figcaption>諮詢前</figcaption>
            </figure>
            <figure>
              <img src={after} alt="模擬後" data-testid="sim-after" />
              <figcaption>模擬示意，非實際結果</figcaption>
            </figure>
          </div>
        )
      ) : (
        <p className="note">請先在規劃頁留下照片。有注射點之後，這裡會產生對應的示意。</p>
      )}
      {kind === "ai" ? <p className="note">這張使用了雲端高品質模擬，仍然不是實際結果。</p> : null}
      <ul className="effect-list">
        {GROUPS.map((group) => {
          const notes = state.rules.filter((rule) => rule.group === group.id && rule.enabled && state.groups[group.id] && selected.counted.some((point) => point.ruleId === rule.id));
          return (
            <li key={group.id} className={state.groups[group.id] ? "" : "off"}>
              <b>{group.title}</b>
              <span>{state.groups[group.id] ? notes.map((rule) => rule.simNote).join("、") || "此區沒有列入的點" : "本次未納入"}</span>
            </li>
          );
        })}
      </ul>
      <details className="cloud">
        <summary>雲端高品質模擬（選用）</summary>
        {health?.ok ? (
          <>
            <p>
              照片會先送到這個應用程式的伺服器，再轉給影像模型。預設是 OpenAI gpt-image-1，金鑰用 IMAGE_API_KEY 或 OPENAI_API_KEY。可改 IMAGE_PROVIDER=gemini，金鑰用 GEMINI_API_KEY。沒有金鑰時，本地示意仍可使用。
            </p>
            <p className="fine">
              {`伺服器：${health.provider ?? "openai"} / ${health.model ?? ""}，${health.configured ? "已設定金鑰" : "尚未設定金鑰"}。`}
            </p>
            <label className="check">
              <input type="checkbox" checked={cloudConsent} onChange={(event) => setCloudConsent(event.target.checked)} />
              <span>我了解這張照片會離開本機，並已另外取得當事人同意。</span>
            </label>
            <button type="button" className="primary" disabled={!cloudConsent || aiBusy || !before} onClick={() => void runAi()}>
              {aiBusy ? "傳送中…" : "產生高品質模擬"}
            </button>
            {aiError ? <p className="caution">{aiError}</p> : null}
          </>
        ) : (
          <p>
            雲端影像模式需要應用程式伺服器，在 GitHub Pages 上無法使用。本地示意仍可使用，不需要金鑰。
          </p>
        )}
      </details>
      <div className="actionbar">
        <button type="button" className="primary" data-testid="goto-export" onClick={() => setStep("export")}>
          做諮詢摘要
        </button>
      </div>
    </section>
  );
}
