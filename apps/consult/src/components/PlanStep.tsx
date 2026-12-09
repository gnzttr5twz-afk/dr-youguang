import { useEffect, useMemo, useState } from "react";
import { GROUPS } from "../config/groups";
import { manualComplete } from "../lib/clinical";
import { areaRows, clinicalNotices, formatDose, planWarnings, productTotals, selectPoints, sideLabel } from "../lib/plan";
import { useSession } from "../state/session";
import { PRODUCT_LABEL, type ManualProfile, type PhotoView, type Pt } from "../types";
import { PhotoStage } from "./PhotoStage";

const MANUAL_ORDER: Array<{ key: keyof ManualProfile; label: string }> = [
  { key: "nose", label: "鼻尖" },
  { key: "upper", label: "上唇最前點" },
  { key: "lower", label: "下唇最前點" },
  { key: "chin", label: "下巴最前點" },
];

export function PlanStep() {
  const session = useSession();
  const { state } = session;
  const [view, setView] = useState<PhotoView>(state.front ? "front" : "side");
  const [showMesh, setShowMesh] = useState(true);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const photo = view === "front" ? state.front : state.side;
  const selected = selectPoints({
    points: state.points,
    rules: state.rules,
    groups: state.groups,
    dismissed: state.dismissed,
    hasFront: Boolean(state.front),
    hasSide: Boolean(state.side),
  });
  const viewPoints = selected.visible.filter((point) => point.view === view);
  const rows = areaRows(state.rules, viewPoints);
  const countedRows = areaRows(state.rules, selected.counted);
  const warnings = planWarnings(state.rules, selected.counted);
  const notices = clinicalNotices(selected.counted);
  const totals = productTotals(selected.counted);
  const placeRule = state.rules.find((rule) => rule.id === state.placeRuleId);
  const nextManual = state.side?.manual ? MANUAL_ORDER.find((item) => !state.side?.manual[item.key]) : MANUAL_ORDER[0];
  const manualReady = state.side ? manualComplete(state.side.manual) : false;

  useEffect(() => {
    if (!state.front && state.side) setView("side");
  }, [state.front, state.side]);

  const selectedPoint = state.points.find((point) => point.id === state.selectedId) ?? null;
  useEffect(() => {
    if (!selectedPoint) return;
    setOpenKey(selectedPoint.scope === "per-side" ? `${selectedPoint.ruleId}:${selectedPoint.side}` : selectedPoint.ruleId);
  }, [selectedPoint?.id, selectedPoint?.ruleId, selectedPoint?.scope, selectedPoint?.side]);

  const eline = useMemo(() => {
    if (view !== "side" || !state.side) return null;
    if (state.sideMode === "manual" && state.side.manual.nose && state.side.manual.chin) {
      return { nose: state.side.manual.nose, chin: state.side.manual.chin };
    }
    if (state.side.landmarks && state.side.landmarkStatus === "ok") {
      return { nose: state.side.landmarks[1], chin: state.side.landmarks[152] };
    }
    return null;
  }, [view, state.side, state.sideMode]);

  function onBackground(x: number, y: number) {
    if (state.placeRuleId) {
      session.addPoint(state.placeRuleId, view, x, y);
      return;
    }
    if (view === "side" && state.sideMode === "manual" && nextManual && !manualReady) {
      session.setManualPoint(nextManual.key, { x, y });
    }
  }

  const placeHint = state.placeRuleId
    ? `點照片放置「${placeRule?.area ?? "注射點"}」`
    : view === "side" && state.sideMode === "manual" && nextManual && !manualReady
      ? `請點選${nextManual.label}（${MANUAL_ORDER.findIndex((item) => item.key === nextManual.key) + 1}/4）`
      : "";

  return (
    <section className="panel">
      <div className="section-head">
        <h1>注射規劃</h1>
        <p>六區預設全開。點一下即可拿掉這次不討論的區域。左右以畫面為準。</p>
      </div>
      <div className="groups">
        {GROUPS.map((group) => (
          <button
            key={group.id}
            type="button"
            data-testid={`group-${group.id}`}
            className={state.groups[group.id] ? "group on" : "group"}
            aria-pressed={state.groups[group.id]}
            onClick={() => session.toggleGroup(group.id)}
          >
            <b>{group.title}</b>
            <small>{group.blurb}</small>
          </button>
        ))}
      </div>
      <div className="totals" data-testid="totals">
        {totals.length ? totals.map((item) => (
          <span key={item.product}>
            {item.product === "ha" ? "玻尿酸" : item.product === "toxin" ? "肉毒桿菌素" : "膠原蛋白刺激劑"}
            <strong>{formatDose(item.total, item.unit)}</strong>
          </span>
        )) : <span>尚未列入注射點</span>}
        <em>六區全開是溝通用總表，同一天是否施作由醫師決定。</em>
      </div>
      {notices.map((notice) => (
        <p key={notice.slice(0, 12)} className="caution">
          {notice}
        </p>
      ))}
      {warnings.map((warning) => (
        <p key={warning} className="note">
          {warning}
        </p>
      ))}
      <div className="plan-grid">
        <div>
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
            <label className="check slim">
              <input type="checkbox" checked={showMesh} onChange={(event) => setShowMesh(event.target.checked)} />
              顯示特徵點
            </label>
            <button type="button" className="text" onClick={session.restoreSuggestions}>
              還原建議點
            </button>
          </div>
          {view === "side" && state.side ? (
            <div className="row-actions">
              {state.side.landmarkStatus === "ok" ? (
                <button type="button" className={state.sideMode === "auto" ? "primary" : ""} onClick={() => session.setSideMode("auto")}>
                  自動 E-line
                </button>
              ) : (
                <span className="fine">側面自動特徵不可靠，請依序點鼻尖、上唇、下唇、下巴。</span>
              )}
              <button type="button" className={state.sideMode === "manual" ? "primary" : ""} onClick={() => session.setSideMode("manual")}>
                手動標定
              </button>
              {manualReady ? (
                <button type="button" className="text" onClick={session.clearManual}>
                  清除標點
                </button>
              ) : null}
            </div>
          ) : null}
          {view === "side" && state.side && state.side.landmarkStatus !== "ok" && manualReady ? (
            <p className="note">側面網格對不上這張照片。已依輪廓估計鼻尖、上下唇與下巴，請拖移白點校正。</p>
          ) : null}
          {photo ? (
            <PhotoStage
              image={photo.image}
              points={viewPoints}
              selectedId={state.selectedId}
              landmarks={photo.landmarkStatus === "ok" ? photo.landmarks : null}
              showMesh={showMesh && photo.landmarkStatus === "ok"}
              showIndex={new URLSearchParams(window.location.search).has("debug")}
              manual={view === "side" ? state.side?.manual : undefined}
              eline={eline}
              placeHint={placeHint}
              onSelect={session.selectPoint}
              onMove={session.movePoint}
              onBackground={onBackground}
              onManualMove={(key: keyof ManualProfile, point: Pt) => session.setManualPoint(key, point)}
            />
          ) : (
            <p className="note">這一面還沒有照片。</p>
          )}
          {photo?.analysis ? (
            <p className="fine">{photo.landmarkStatus === "pending" ? "分析中…" : "左右以畫面為準。自拍鏡像時，客戶的左右會對調。"}</p>
          ) : null}
        </div>
        <div className="plan-list">
          <div className="row-actions">
            <label>
              新增注射點
              <select
                value={state.placeRuleId ?? ""}
                onChange={(event) => session.setPlaceRule(event.target.value || null)}
              >
                <option value="">選擇區域後點照片</option>
                {state.rules
                  .filter((rule) => rule.enabled && state.groups[rule.group] && (rule.view === "both" || rule.view === view))
                  .map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.area} · {PRODUCT_LABEL[rule.product]}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {rows.length === 0 ? <p className="note">這一面還沒有建議點。若特徵點還在偵測，請稍候；也可以手動新增。</p> : null}
          {rows.map((row) => {
            const outside = row.sum > row.rule.doseMax + 1e-6 || row.sum < row.rule.doseMin - 1e-6;
            const linked = Boolean(state.front) && view === "side";
            return (
              <article key={row.key} className={openKey === row.key ? "area open" : "area"} id={`area-${row.key}`}>
                <button type="button" className="area-head" onClick={() => setOpenKey(openKey === row.key ? null : row.key)}>
                  <span>
                    <b>{row.rule.area}</b>
                    <small>
                      {PRODUCT_LABEL[row.rule.product]}
                      {row.rule.scope === "per-side" ? ` · ${sideLabel(row.side)}` : ""}
                      {linked ? " · 與正面同一計畫" : ""}
                    </small>
                  </span>
                  <strong className={outside ? "warn" : ""}>{formatDose(row.sum, row.rule.unit)}</strong>
                </button>
                {openKey === row.key ? (
                  <div className="area-body">
                    <p className="fine">
                      參考 {formatDose(row.rule.doseMin, row.rule.unit)}–{formatDose(row.rule.doseMax, row.rule.unit)}
                      {row.rule.scope === "per-side" ? "／每側" : "／總量"}。{row.points[0]?.depth}
                    </p>
                    {row.rule.caution ? <p className="caution tight">{row.rule.caution}</p> : null}
                    {row.points.map((point, index) => (
                      <div key={point.id} id={`point-${point.id}`} className={state.selectedId === point.id ? "point-edit selected" : "point-edit"}>
                        <button type="button" onClick={() => session.selectPoint(point.id)}>
                          點 {index + 1}
                        </button>
                        <input
                          aria-label={`${point.area}劑量`}
                          inputMode="decimal"
                          disabled={linked}
                          value={point.dose}
                          onChange={(event) => session.setDose(point.id, Number(event.target.value))}
                        />
                        <span>{point.unit === "vial" ? "瓶" : point.unit}</span>
                        <button type="button" className="text" onClick={() => session.deletePoint(point.id)}>
                          刪除
                        </button>
                      </div>
                    ))}
                    {!linked ? (
                      <label className="stack">
                        層次／手法提示
                        <textarea value={row.points[0]?.depth ?? row.rule.depth} rows={2} onChange={(event) => row.points.forEach((point) => session.setDepth(point.id, event.target.value))} />
                      </label>
                    ) : (
                      <p className="fine">劑量請在正面調整，側面的點只用來對位置，不重複加進總量。</p>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
          <h2>比例與評估</h2>
          <div className="cards">
            {(view === "front" ? state.front?.analysis : state.side?.analysis)?.cards.map((card) => (
              <article key={card.id} className={`metric ${card.tone}`}>
                <h3>{card.title}</h3>
                <p>{card.value}</p>
                <small>{card.detail}</small>
              </article>
            )) ?? <p className="fine">特徵點完成後會顯示三庭、五眼、對稱或 E-line。</p>}
          </div>
          <p className="fine">靜態照片看不準動態紋。額頭、眉間、魚尾請請客戶做表情後再確認。</p>
          <p className="fine">列入總量的區域 {countedRows.length} 區。新增的點會另外計入總量。</p>
        </div>
      </div>
      <div className="actionbar">
        <button type="button" className="primary" data-testid="goto-simulate" onClick={() => session.setStep("simulate")}>
          產生模擬
        </button>
      </div>
    </section>
  );
}
