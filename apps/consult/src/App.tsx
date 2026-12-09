import { useState } from "react";
import { ConsentStep } from "./components/ConsentStep";
import { CaptureStep } from "./components/CaptureStep";
import { ExportStep } from "./components/ExportStep";
import { PlanStep } from "./components/PlanStep";
import { RulesDialog } from "./components/RulesDialog";
import { SimulateStep } from "./components/SimulateStep";
import { SessionProvider, useSession, type Step } from "./state/session";

const STEPS: Array<{ id: Step; label: string }> = [
  { id: "consent", label: "同意" },
  { id: "photos", label: "照片" },
  { id: "plan", label: "規劃" },
  { id: "simulate", label: "模擬" },
  { id: "export", label: "摘要" },
];

export default function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}

function Shell() {
  const session = useSession();
  const { state } = session;
  const [rulesOpen, setRulesOpen] = useState(false);
  const [askClear, setAskClear] = useState(false);
  const ready = Boolean(state.front || state.side);

  function canOpen(step: Step) {
    if (step === "consent") return true;
    if (!state.consent) return false;
    if (step === "photos") return true;
    return ready;
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg className="mark" viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="16" fill="#221c16" />
            <circle cx="32" cy="32" r="16" fill="none" stroke="#e7d3b4" strokeWidth="2.4" />
            <circle cx="32" cy="32" r="4.2" fill="#e7d3b4" />
          </svg>
          <div>
            <strong>Dr. 有光</strong>
            <span>醫美注射規劃</span>
          </div>
        </div>
        <div className="top-actions">
          <button type="button" onClick={() => setRulesOpen(true)}>
            規則
          </button>
          <button type="button" onClick={() => setAskClear(true)}>
            清除本次
          </button>
        </div>
      </header>
      <p className="banner">參考規劃，不是處方。部位、產品、層次與劑量由執行醫師決定。模擬影像為示意，非實際結果。</p>
      <nav className="stepper" aria-label="諮詢步驟">
        {STEPS.map((step, index) => (
          <button
            key={step.id}
            type="button"
            data-testid={`step-${step.id}`}
            className={state.step === step.id ? "current" : ""}
            disabled={!canOpen(step.id)}
            onClick={() => session.setStep(step.id)}
          >
            <i>{index + 1}</i>
            {step.label}
          </button>
        ))}
      </nav>
      <main>
        {state.step === "consent" ? (
          <ConsentStep
            checked={state.consent}
            onChange={(checked) => (checked ? session.acceptConsent() : session.clearSession())}
            onContinue={() => {
              session.acceptConsent();
              session.setStep("photos");
            }}
          />
        ) : null}
        {state.step === "photos" ? (
          <CaptureStep
            front={state.front}
            side={state.side}
            modelStatus={state.modelStatus}
            modelError={state.modelError}
            photoError={state.photoError}
            onFile={session.setPhotoFromFile}
            onSamples={session.loadSamples}
            onRetryModel={session.retryModel}
            onContinue={() => session.setStep("plan")}
          />
        ) : null}
        {state.step === "plan" ? <PlanStep /> : null}
        {state.step === "simulate" ? <SimulateStep /> : null}
        {state.step === "export" ? <ExportStep /> : null}
      </main>
      {rulesOpen ? (
        <RulesDialog rules={state.rules} onChange={session.updateRules} onReset={session.resetRules} onClose={() => setRulesOpen(false)} />
      ) : null}
      {askClear ? (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="dialog confirm">
            <h2>清除本次諮詢？</h2>
            <p>會刪掉這次的照片、分析、注射點和模擬，無法復原。規則表的調整會留在這台裝置。</p>
            <div className="row-actions">
              <button type="button" onClick={() => setAskClear(false)}>
                取消
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  session.clearSession();
                  setAskClear(false);
                }}
              >
                清除
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
