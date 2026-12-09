import { useState } from "react";
import { GROUPS } from "../config/groups";
import { cloneRules, mergeStoredRules } from "../config/injectionRules";
import { downloadBlob } from "../lib/images";
import { PRODUCT_LABEL } from "../types";
import type { InjectionRule } from "../types";

export function RulesDialog({
  rules,
  onChange,
  onReset,
  onClose,
}: {
  rules: InjectionRule[];
  onChange: (rules: InjectionRule[]) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");

  function patch(id: string, partial: Partial<InjectionRule>) {
    onChange(rules.map((rule) => (rule.id === id ? { ...rule, ...partial } : rule)));
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="rules-title">
      <div className="dialog">
        <header className="dialog-head">
          <div>
            <h2 id="rules-title">規則表</h2>
            <p>預設寫在 src/config/injectionRules.ts。這裡的調整只存在這台裝置。</p>
          </div>
          <button type="button" className="text" onClick={onClose}>
            關閉
          </button>
        </header>
        <div className="dialog-actions">
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([JSON.stringify(rules, null, 2)], { type: "application/json" });
              downloadBlob(blob, "dr-youguang-rules.json");
            }}
          >
            匯出 JSON
          </button>
          <label className="file-btn">
            匯入 JSON
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  onChange(mergeStoredRules(JSON.parse(await file.text())));
                  setMessage("已匯入。錨點與模擬方式仍以程式裡的規則檔為準。");
                } catch {
                  setMessage("檔案無法讀取。");
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              if (confirm("恢復程式檔裡的預設劑量與層次提示？")) onReset();
            }}
          >
            恢復預設
          </button>
        </div>
        {message ? <p className="note">{message}</p> : null}
        <div className="rule-list">
          {GROUPS.map((group) => (
            <section key={group.id}>
              <h3>{group.title}</h3>
              {rules
                .filter((rule) => rule.group === group.id)
                .map((rule) => (
                  <article key={rule.id} className="rule-card">
                    <label className="check">
                      <input type="checkbox" checked={rule.enabled} onChange={(event) => patch(rule.id, { enabled: event.target.checked })} />
                      <span>
                        {rule.area}
                        <small>
                          {PRODUCT_LABEL[rule.product]} · {rule.scope === "per-side" ? "每側" : "總量"}
                        </small>
                      </span>
                    </label>
                    <div className="dose-grid">
                      <label>
                        最小
                        <input inputMode="decimal" value={rule.doseMin} onChange={(event) => patch(rule.id, { doseMin: Number(event.target.value) })} />
                      </label>
                      <label>
                        預設
                        <input inputMode="decimal" value={rule.defaultDose} onChange={(event) => patch(rule.id, { defaultDose: Number(event.target.value) })} />
                      </label>
                      <label>
                        最大
                        <input inputMode="decimal" value={rule.doseMax} onChange={(event) => patch(rule.id, { doseMax: Number(event.target.value) })} />
                      </label>
                      <span className="unit">{rule.unit === "vial" ? "瓶" : rule.unit}</span>
                    </div>
                    <label className="stack">
                      層次／手法提示
                      <textarea value={rule.depth} rows={2} onChange={(event) => patch(rule.id, { depth: event.target.value })} />
                    </label>
                    {rule.caution ? <p className="caution tight">{rule.caution}</p> : null}
                    {!rule.enabled ? <p className="note">此列預設關閉，勾選後才會出現在規劃裡。</p> : null}
                  </article>
                ))}
            </section>
          ))}
        </div>
        <p className="fine">
          還原程式預設會使用 {cloneRules().length} 列規則。已放上照片的注射點不會自動改劑量，可在規劃頁按「還原建議點」。
        </p>
      </div>
    </div>
  );
}
