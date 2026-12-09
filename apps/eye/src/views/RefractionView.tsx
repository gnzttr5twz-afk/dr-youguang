import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DETECT_WIDTH, median } from '../optics';
import { eyeName } from '../format';
import { buildEyeResult, hoursForDraft } from '../rx';
import { clearDraft, loadDraft, loadStore, saveDraft, setCameraProfile, upsertHistory } from '../storage';
import type { DistanceSource, EyeDraft, EyeId, RefractionRecord, Trial } from '../types';
import { useDistanceSession } from '../distance/useDistanceSession';
import { CalibrateCard, CmControl, navigate } from '../components/ui';
import { FanChart, Grating } from '../components/charts';
import { IlluCard, IlluCover, IlluGlasses, IlluTape } from '../components/illu';
import {
  confirmCue,
  currentLine,
  guideSay,
  guideSayIfIdle,
  guideStop,
  loadSpeak,
  saveSpeak,
  setGuidanceEnabled,
  softTick,
  spokenHour,
  spokenRecord,
  unlockGuidance,
  zhInt,
} from '../speech';
import { ResultBody } from './ResultBody';

type Step = 'prep' | 'card' | 'distance' | 'cover' | 'fan' | 'far' | 'near' | 'done';

interface Wizard {
  step: Step;
  age: number | null;
  eye: EyeId;
  mode: 'camera' | 'tape' | 'rough' | 'arm';
  eyes: Record<EyeId, EyeDraft>;
  workingCm: number;
  meridian: 'A' | 'B';
  id: string;
  pxPerMm: number | null;
  createdAt: string | null;
  redoCard: boolean;
  redoCamera: boolean;
}

const STEPS = new Set<Step>(['prep', 'card', 'distance', 'cover', 'fan', 'far', 'near', 'done']);

function emptyEye(): EyeDraft {
  return { fanSame: false, fanHour: null, fanNudge: 0, trialsA: [], trialsB: [], near: [], neverClear: false };
}

function fresh(): Wizard {
  return {
    step: 'prep',
    age: null,
    eye: 'OD',
    mode: 'camera',
    eyes: { OD: emptyEye(), OS: emptyEye() },
    workingCm: 40,
    meridian: 'A',
    id: crypto.randomUUID(),
    pxPerMm: loadStore().pxPerMm,
    createdAt: null,
    redoCard: false,
    redoCamera: false,
  };
}

function isWizard(value: unknown): value is Wizard {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<Wizard>;
  return typeof row.step === 'string' && STEPS.has(row.step as Step) && !!row.eyes && typeof row.id === 'string';
}

function stepNumber(step: Step, eye: EyeId): number {
  if (step === 'prep') return 1;
  if (step === 'card') return 2;
  if (step === 'distance') return 3;
  if (step === 'done') return 5;
  return eye === 'OS' ? 5 : 4;
}

function sourceFor(mode: Wizard['mode']): DistanceSource {
  if (mode === 'rough') return 'camera-rough';
  if (mode === 'arm') return 'camera-arm';
  if (mode === 'tape') return 'tape';
  return 'camera-calibrated';
}

function makeRecord(w: Wizard): RefractionRecord {
  const eyes: RefractionRecord['eyes'] = {};
  (['OD', 'OS'] as const).forEach((id) => {
    const draft = w.eyes[id];
    const empty = !draft.neverClear && draft.trialsA.length === 0 && draft.trialsB.length === 0;
    if (empty) return;
    const hours = hoursForDraft(draft.fanSame, draft.fanHour);
    eyes[id] = buildEyeResult({
      age: w.age ?? 30,
      fanHour: draft.fanSame ? null : draft.fanHour,
      fanNudge: 0,
      hourA: hours.A,
      hourB: hours.B,
      trialsA: draft.trialsA,
      trialsB: draft.trialsB,
      nearCms: draft.near,
      workingCm: w.workingCm,
      neverClear: draft.neverClear,
    });
  });
  const trials = (['OD', 'OS'] as const).flatMap((id) => [...w.eyes[id].trialsA, ...w.eyes[id].trialsB]);
  let distanceSource: DistanceSource = 'tape';
  if (trials.some((t) => t.source === 'camera-rough')) distanceSource = 'camera-rough';
  else if (trials.some((t) => t.source === 'camera-calibrated')) distanceSource = 'camera-calibrated';
  return {
    type: 'refraction',
    id: w.id,
    createdAt: w.createdAt ?? new Date().toISOString(),
    age: w.age ?? 0,
    pxPerMm: w.pxPerMm ?? 5,
    distanceSource,
    eyes,
  };
}

function distanceCm(mode: Wizard['mode'], manualCm: number, session: ReturnType<typeof useDistanceSession>): number | null {
  if (mode === 'tape') return manualCm;
  const mm = session.readStableMm() ?? session.stableMm;
  if (mm == null) return null;
  return Math.round(mm) / 10;
}

const HELP: Record<string, string> = {
  prep: '填年齡就好。接下來會請你對一下卡片、量一次距離，然後兩眼各看幾次線。全程不用記專門名詞。',
  card: '拿出健保卡、身分證或信用卡，短邊貼著螢幕，拉到跟畫面上的線一樣長。卡片要貼著螢幕，不要懸空。',
  distance: '用捲尺量眼睛到手機螢幕，放在 40 公分，臉正對鏡頭、雙眼睜開。鏡頭會記住你的眼睛，之後就不用再量。',
  cover: '用手輕輕蓋住另一隻眼，或把那隻眼閉上。不要瞇著要測的那隻眼。',
  fan: '如果有一條特別黑，點它。如果每一條都差不多，按「都一樣」。',
  far: '先拿遠，線要糊掉。再慢慢靠近。線剛好分開、看得清楚時按「清楚了」。不要等到非常銳利才按，也不要瞇眼。',
  near: '看中間的小字，慢慢把手機靠近。小字一開始持續看不清，就按「糊了」。',
  done: '上面的度數是大約值。拿去配眼鏡之前，請眼科或驗光師再驗一次。',
};

export function RefractionView() {
  const session = useDistanceSession();
  const [wizard, setWizard] = useState<Wizard>(() => {
    const draft = loadDraft<unknown>();
    return isWizard(draft) ? draft : fresh();
  });
  const [manualCm, setManualCm] = useState(40);
  const [nearCm, setNearCm] = useState(22);
  const [speak, setSpeak] = useState(loadSpeak);
  const ackRef = useRef('');
  const [help, setHelp] = useState<string | null>(null);
  const [noTape, setNoTape] = useState(false);
  const [cardCal, setCardCal] = useState(false);
  const [calBusy, setCalBusy] = useState(false);
  const [calMsg, setCalMsg] = useState<string | null>(null);

  useEffect(() => {
    if (wizard.step === 'done') return;
    saveDraft(wizard);
  }, [wizard]);

  const setRough = session.setRough;
  useEffect(() => {
    setRough(wizard.mode === 'rough');
  }, [wizard.mode, setRough]);

  const record = useMemo(() => (wizard.step === 'done' ? makeRecord(wizard) : null), [wizard]);
  const script = spokenStep(wizard, record);
  useEffect(() => {
    setGuidanceEnabled(speak);
    const prefix = ackRef.current;
    ackRef.current = '';
    if (!speak) return;
    guideSay(prefix ? `${prefix}${script}` : script);
  }, [speak, script]);

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const warm = () => synth.getVoices();
    warm();
    synth.addEventListener('voiceschanged', warm);
    return () => synth.removeEventListener('voiceschanged', warm);
  }, []);

  const cmRef = useRef<number | null>(null);
  useEffect(() => {
    if (!speak || wizard.step !== 'far') return;
    const id = window.setInterval(() => {
      const current = cmRef.current;
      if (current == null) return;
      softTick();
      guideSayIfIdle(`現在大約${zhInt(current)}公分。`);
    }, 4000);
    return () => window.clearInterval(id);
  }, [speak, wizard.step]);

  useEffect(() => {
    if (!record) return;
    upsertHistory(record);
    clearDraft();
  }, [record]);

  function toggleSpeak() {
    const next = !speak;
    setSpeak(next);
    saveSpeak(next);
    if (next) unlockGuidance(currentLine() || script || '語音說明打開了。');
    else guideStop();
  }

  function goCover(eye: EyeId, mode: Wizard['mode'] = wizard.mode) {
    setWizard((w) => ({
      ...w,
      mode,
      eye,
      step: 'cover',
      meridian: 'A',
      eyes: { ...w.eyes, [eye]: { ...emptyEye(), ...w.eyes[eye], trialsA: [], trialsB: [], near: [], fanHour: null, fanSame: false } },
    }));
  }

  async function calibrateCamera() {
    if (session.status === 'idle' || session.status === 'error') {
      await session.start();
      setCalMsg('鏡頭開了。臉放正，確認捲尺是 40 公分，再按一次。');
      return;
    }
    setCalBusy(true);
    setCalMsg('看著鏡頭，不要動。');
    const samples: number[] = [];
    const started = performance.now();
    while (performance.now() - started < 1600) {
      const live = session.liveRef.current;
      if (live.facing && live.feature === 'iris' && live.featurePx) samples.push(live.featurePx);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    setCalBusy(false);
    if (samples.length < 8) {
      setCalMsg('還沒看清你的眼睛。請靠近一點、光線打在臉上，或按「沒有捲尺？」。');
      setNoTape(true);
      return;
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const mid = median(sorted);
    setCameraProfile({
      k: 400 * mid,
      feature: 'iris',
      detectWidth: DETECT_WIDTH,
      calibratedAtMm: 400,
      createdAt: new Date().toISOString(),
      stability: mid > 0 ? (sorted[Math.floor(sorted.length * 0.75)] - sorted[Math.floor(sorted.length * 0.25)]) / mid : 1,
      method: 'tape',
    });
    session.refreshProfile();
    setCalMsg(null);
    goCover('OD', 'camera');
  }

  async function finishArmCal() {
    if (session.status === 'idle' || session.status === 'error') {
      await session.start();
      unlockGuidance('鏡頭開了。手臂伸直，健保卡放在臉旁邊，跟眼睛一樣遠，對準黃框，再點卡片放好了。');
      return;
    }
    setCalBusy(true);
    const samples: number[] = [];
    const started = performance.now();
    while (performance.now() - started < 1400) {
      const live = session.liveRef.current;
      if (live.feature === 'iris' && live.featurePx) samples.push(live.featurePx);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    setCalBusy(false);
    if (samples.length < 6) {
      unlockGuidance('還沒看到眼睛。請看著鏡頭，卡片放在臉旁邊，再點一次。');
      return;
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const mid = median(sorted);
    setCameraProfile({
      k: 600 * mid,
      feature: 'iris',
      detectWidth: DETECT_WIDTH,
      calibratedAtMm: 600,
      createdAt: new Date().toISOString(),
      stability: mid > 0 ? (sorted[Math.floor(sorted.length * 0.75)] - sorted[Math.floor(sorted.length * 0.25)]) / mid : 1,
      method: 'arm',
    });
    session.refreshProfile();
    session.setRough(false);
    const warning = '好。我把伸直的手臂當成六十公分，再用卡片的長度幫忙。這比捲尺粗，度數可能差大約七十五度。';
    const cover = '請用手遮住左眼。只用右眼看。遮好了就點準備好了。';
    ackRef.current = warning;
    unlockGuidance(warning + cover);
    goCover('OD', 'arm');
  }

  function beginRough() {
    session.setRough(true);
    const warning = '這次沒有校正距離，只靠眼睛大小大概估。誤差可能超過一百度。';
    const cover = '請用手遮住左眼。只用右眼看。遮好了就點準備好了。';
    ackRef.current = warning;
    unlockGuidance(warning + cover);
    void session.start();
    goCover('OD', 'rough');
  }

  function recordFar(kind: Trial['kind']) {
    const value = distanceCm(wizard.mode, manualCm, session);
    if (value == null || (wizard.mode !== 'tape' && value > 95 && kind === 'blur')) return;
    confirmCue();
    ackRef.current = `好，記下來了，距離${zhInt(value)}公分。`;
    const trial: Trial = { kind, cm: Math.round(value * 10) / 10, source: sourceFor(wizard.mode) };
    setWizard((w) => {
      const key = w.meridian === 'A' ? 'trialsA' : 'trialsB';
      const nextList = [...w.eyes[w.eye][key], trial];
      const eyeDraft = { ...w.eyes[w.eye], [key]: nextList };
      if (nextList.length < 3) return { ...w, eyes: { ...w.eyes, [w.eye]: eyeDraft } };
      if (w.meridian === 'A') return { ...w, meridian: 'B', eyes: { ...w.eyes, [w.eye]: eyeDraft } };
      return { ...w, step: 'near', eyes: { ...w.eyes, [w.eye]: eyeDraft } };
    });
  }

  function recordNear() {
    const value = distanceCm(wizard.mode, nearCm, session);
    if (value == null) return;
    confirmCue();
    ackRef.current = `好，記下來了，距離${zhInt(value)}公分。`;
    setWizard((w) => {
      const near = [...w.eyes[w.eye].near, Math.round(value * 10) / 10];
      const eyeDraft = { ...w.eyes[w.eye], near };
      if (near.length < 3) return { ...w, eyes: { ...w.eyes, [w.eye]: eyeDraft } };
      if (w.eye === 'OD') {
        return { ...w, eye: 'OS', step: 'cover', meridian: 'A', eyes: { ...w.eyes, [w.eye]: eyeDraft, OS: emptyEye() } };
      }
      return { ...w, step: 'done', createdAt: w.createdAt ?? new Date().toISOString(), eyes: { ...w.eyes, [w.eye]: eyeDraft } };
    });
  }

  const n = stepNumber(wizard.step, wizard.eye);
  const trials = wizard.meridian === 'A' ? wizard.eyes[wizard.eye].trialsA : wizard.eyes[wizard.eye].trialsB;
  const hour = hoursForDraft(wizard.eyes[wizard.eye].fanSame, wizard.eyes[wizard.eye].fanHour)[wizard.meridian];
  const cm = wizard.step === 'near' ? distanceCm(wizard.mode, nearCm, session) : distanceCm(wizard.mode, manualCm, session);
  cmRef.current = cm;
  const savedCamera = loadStore().camera;
  const showVideo =
    wizard.mode !== 'tape' &&
    (wizard.step === 'distance' || wizard.step === 'far' || wizard.step === 'near' || wizard.step === 'fan') &&
    session.status !== 'idle';

  return (
    <div className="flow">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => (wizard.step === 'prep' ? navigate('/') : setWizard((w) => back(w)))}>
          返回
        </button>
        <div className="step-label" data-testid="step-label">
          {wizard.step === 'done' ? '結果' : `第 ${n}/5 步`}
        </div>
        <button type="button" className="text-btn" aria-pressed={speak} onClick={toggleSpeak}>
          {speak ? '語音開' : '語音'}
        </button>
        <button type="button" className="text-btn" onClick={() => setHelp(wizard.step)}>
          怎麼用？
        </button>
      </header>
      <button
        type="button"
        className="btn btn-soft replay-bar"
        data-testid="replay"
        onClick={() => {
          if (speak) unlockGuidance(script);
        }}
      >
        再說一次
      </button>
      <div className="progress" aria-hidden="true">
        <span style={{ width: `${wizard.step === 'done' ? 100 : (n / 5) * 100}%` }} />
      </div>
      <div className="video-slot">
        <video
          ref={session.videoRef}
          className={wizard.step === 'distance' && showVideo ? 'cam-large' : showVideo ? 'cam-pip-fixed' : 'cam-park'}
          playsInline
          muted
          autoPlay
        />
        {wizard.step === 'distance' && cardCal && showVideo && <div className="card-guide" aria-hidden="true" />}
      </div>

      {wizard.step === 'prep' && (
        <Screen
          instruction="先告訴我年紀。請把眼鏡拿下來。"
          illustration={<IlluGlasses />}
          primary="下一步"
          testId="intro-next"
          disabled={wizard.age == null || wizard.age < 6 || wizard.age > 100}
          onPrimary={() => setWizard((w) => ({ ...w, step: 'card' }))}
        >
          <label className="field">
            年齡
            <input
              data-testid="age"
              inputMode="numeric"
              value={wizard.age ?? ''}
              placeholder="例如 46"
              onChange={(e) => {
                const raw = e.target.value.trim();
                const value = Number(raw);
                setWizard((w) => ({ ...w, age: raw && Number.isFinite(value) ? Math.round(value) : null }));
              }}
            />
          </label>
          <p className="muted">測出來的度數不能拿去配眼鏡。</p>
        </Screen>
      )}

      {wizard.step === 'card' && wizard.pxPerMm && !wizard.redoCard && (
        <Screen
          instruction="上次已經對過卡片，可以直接用。"
          illustration={<IlluCard />}
          primary="用上次的"
          testId="cal-reuse"
          onPrimary={() => setWizard((w) => ({ ...w, step: 'distance' }))}
          extra={
            <button type="button" className="text-btn" onClick={() => setWizard((w) => ({ ...w, redoCard: true }))}>
              重新對卡片
            </button>
          }
        />
      )}

      {wizard.step === 'card' && (!wizard.pxPerMm || wizard.redoCard) && (
        <div className="flow-scroll">
          <p className="say">把卡片短邊貼在螢幕上，拉到跟這條線一樣長。</p>
          <IlluCard />
          <CalibrateCard simple onDone={(pxPerMm) => setWizard((w) => ({ ...w, pxPerMm, redoCard: false, step: 'distance' }))} />
        </div>
      )}

      {wizard.step === 'distance' && (
        <Screen
          instruction={
            cardCal
              ? '手臂伸直。健保卡放在臉旁邊，跟眼睛一樣遠，長邊對準黃框。'
              : savedCamera && !wizard.redoCamera
                ? '距離上次記過了。接下來測右眼。'
                : '用捲尺把手機放在離眼睛 40 公分，看著鏡頭。'
          }
          illustration={<IlluTape />}
          primary={
            cardCal
              ? session.status === 'idle' || session.status === 'error'
                ? '打開鏡頭'
                : calBusy
                  ? '記住中…'
                  : '卡片放好了'
              : savedCamera && !wizard.redoCamera
                ? '開始測右眼'
                : session.status === 'idle' || session.status === 'error'
                  ? '打開鏡頭'
                  : calBusy
                    ? '記住中…'
                    : '40 公分，記下來'
          }
          testId="distance-next"
          disabled={calBusy}
          onPrimary={() => {
            if (cardCal) {
              void finishArmCal();
              return;
            }
            if (savedCamera && !wizard.redoCamera) {
              void session.start();
              goCover('OD', savedCamera.method === 'arm' ? 'arm' : 'camera');
              return;
            }
            void calibrateCamera();
          }}
          extra={
            <div className="stack">
              {noTape && !cardCal ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    data-testid="use-card"
                    onClick={() => {
                      setCardCal(true);
                      setNoTape(false);
                      session.setRough(false);
                      unlockGuidance('把手臂伸直。健保卡放在臉旁邊，跟眼睛一樣遠，長邊對準黃框，再點卡片放好了。這比捲尺粗一點。');
                      void session.start();
                    }}
                  >
                    用卡片，手臂伸直
                  </button>
                  <button type="button" className="btn btn-ghost" data-testid="use-rough" onClick={beginRough}>
                    先大概估
                  </button>
                  <p className="muted">大概估沒有校正，誤差可能超過一百度。</p>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    data-testid="use-tape"
                    onClick={() => {
                      session.stop();
                      unlockGuidance('改成自己輸入公分。請用手遮住左眼。只用右眼看。');
                      goCover('OD', 'tape');
                    }}
                  >
                    我自己輸入公分
                  </button>
                </>
              ) : (
                !cardCal && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    data-testid="no-tape"
                    onClick={() => {
                      setNoTape(true);
                      unlockGuidance('沒有捲尺也可以。點用卡片、手臂伸直。或點先大概估，那樣會比較不準。');
                    }}
                  >
                    沒有捲尺？
                  </button>
                )
              )}
            </div>
          }
        >
          {showVideo && session.status === 'need-face' && <p className="muted">還沒看到臉。請把臉放在畫面裡。</p>}
          {session.error && <p className="muted">{session.error}</p>}
          {calMsg && <p className="muted">{calMsg}</p>}
          {cardCal && <p className="muted">卡片長邊是 8.6 公分。對準黃框就代表手臂大約伸直。</p>}
        </Screen>
      )}

      {wizard.step === 'cover' && (
        <Screen
          instruction={`請用手遮住${wizard.eye === 'OD' ? '左' : '右'}眼，只用${eyeName(wizard.eye)}看。`}
          illustration={<IlluCover eye={wizard.eye === 'OD' ? '右' : '左'} />}
          primary="準備好了"
          testId="cover-ok"
          onPrimary={() => setWizard((w) => ({ ...w, step: 'fan' }))}
        />
      )}

      {wizard.step === 'fan' && (
        <div className="flow-fill">
          <div style={{ padding: '8px 18px 0' }}>
            <p className="say">哪一條線最黑最清楚？</p>
          </div>
          <div className="chart-stage">
            <FanChart
              selected={wizard.eyes[wizard.eye].fanHour}
              onSelect={(hour) => {
                confirmCue();
                ackRef.current = `你選了${spokenHour(hour)}。`;
                setWizard((w) => ({
                  ...w,
                  step: 'far',
                  meridian: 'A',
                  eyes: { ...w.eyes, [w.eye]: { ...w.eyes[w.eye], fanSame: false, fanHour: hour, fanNudge: 0, trialsA: [], trialsB: [] } },
                }));
              }}
            />
          </div>
          <div className="dock">
            <button
              type="button"
              className="btn btn-ghost"
              data-testid="fan-same"
              onClick={() => {
                confirmCue();
                ackRef.current = '都一樣，沒有哪一條特別黑。';
                setWizard((w) => ({
                  ...w,
                  step: 'far',
                  meridian: 'A',
                  eyes: { ...w.eyes, [w.eye]: { ...w.eyes[w.eye], fanSame: true, fanHour: null, fanNudge: 0, trialsA: [], trialsB: [] } },
                }));
              }}
            >
              都一樣
            </button>
          </div>
        </div>
      )}

      {wizard.step === 'far' && wizard.pxPerMm && (
        <div
          className="flow-fill far-hit"
          data-testid="trial-blur"
          onClick={() => recordFar('blur')}
        >
          <div style={{ padding: '8px 18px 0' }}>
            <p className="kicker">
              {eyeName(wizard.eye)} · 第 {Math.min(trials.length + 1, 3)}/3 次
              {wizard.meridian === 'B' ? ' · 換一組線' : ''}
            </p>
            <p className="say">把手機拿遠到線變模糊，再慢慢靠近。線剛好清楚時，點螢幕任何地方。</p>
          </div>
          <div className="chart-stage">
            <Grating hour={hour} distanceMm={(cm ?? 40) * 10} pxPerMm={wizard.pxPerMm} />
          </div>
          <div className="dock">
            <p className="live-degree" data-testid="live-distance">
              {cm == null ? '—' : Math.round(cm)}
              <span>公分</span>
            </p>
            <p className="far-cta">清楚了</p>
            <div onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
              {wizard.mode === 'tape' && <CmControl quiet value={manualCm} onChange={setManualCm} min={8} max={400} />}
              {wizard.mode !== 'tape' && cm == null && (
                <button type="button" className="text-btn" onClick={() => setWizard((w) => ({ ...w, mode: 'tape' }))}>
                  改成自己輸入公分
                </button>
              )}
              <button type="button" className="text-btn" data-testid="trial-clear" disabled={cm == null} onClick={() => recordFar('clear')}>
                還沒變模糊
              </button>
            </div>
          </div>
        </div>
      )}

      {wizard.step === 'near' && (
        <div className="flow-fill">
          <div style={{ padding: '8px 18px 0' }}>
            <p className="kicker">
              {eyeName(wizard.eye)} · 看近 · 第 {Math.min(wizard.eyes[wizard.eye].near.length + 1, 3)}/3 次
            </p>
            <p className="say">把手機慢慢靠近，小字開始看不清時按「糊了」。</p>
          </div>
          <div className="chart-stage">
            <p style={{ fontSize: 28, fontWeight: 750, textAlign: 'center', margin: 0 }}>
              有光
              <br />
              山高月小
            </p>
          </div>
          <div className="dock">
            <p className="live-degree">
              {cm == null ? '—' : Math.round(cm)}
              <span>公分</span>
            </p>
            {wizard.mode === 'tape' && <CmControl quiet value={nearCm} onChange={setNearCm} min={8} max={80} />}
            <button type="button" className="btn btn-primary" data-testid="near-blur" disabled={cm == null} onClick={recordNear}>
              糊了
            </button>
          </div>
        </div>
      )}

      {wizard.step === 'done' && record && (
        <div className="flow-scroll">
          <ResultBody record={record} />
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/')}>
            回到首頁
          </button>
        </div>
      )}

      {help && (
        <div className="help-sheet" onClick={() => setHelp(null)}>
          <div className="help-card" onClick={(event) => event.stopPropagation()}>
            <h2>怎麼用</h2>
            <p>{HELP[help] ?? HELP.prep}</p>
            <button type="button" className="btn btn-primary" onClick={() => setHelp(null)}>
              知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function countWord(index: number): string {
  return ['第一次', '第二次', '第三次', '第四次'][index] ?? '再一次';
}

function spokenStep(w: Wizard, result: RefractionRecord | null): string {
  if (w.step === 'prep') return '先告訴我年紀。請把眼鏡拿下來。';
  if (w.step === 'card') {
    return w.pxPerMm && !w.redoCard
      ? '上次已經對過卡片，可以直接用。'
      : '把卡片短邊貼在螢幕上，拉到跟線一樣長，然後點對好了。';
  }
  if (w.step === 'distance') return '用捲尺把手機放在離眼睛四十公分，看著鏡頭。';
  if (w.step === 'cover') {
    const other = w.eye === 'OD' ? '左' : '右';
    const mine = w.eye === 'OD' ? '右' : '左';
    return `請用手遮住${other}眼。只用${mine}眼看。遮好了就點準備好了。`;
  }
  if (w.step === 'fan') {
    return '哪一條線最黑最清楚？正上方是十二點，右邊是三點，下方是六點，左邊是九點。點那一條。都差不多就點都一樣。';
  }
  if (w.step === 'far') {
    const count = (w.meridian === 'A' ? w.eyes[w.eye].trialsA : w.eyes[w.eye].trialsB).length;
    const swap = w.meridian === 'B' ? '換一組線。' : '';
    const eye = w.eye === 'OD' ? '右眼' : '左眼';
    return `${eye}，${countWord(count)}。${swap}把手機拿遠到線變模糊，再慢慢靠近。線剛好變清楚時，點螢幕任何地方。`;
  }
  if (w.step === 'near') {
    const count = w.eyes[w.eye].near.length;
    const eye = w.eye === 'OD' ? '右眼' : '左眼';
    return `${eye}看近，${countWord(count)}。把手機慢慢靠近。小字開始看不清時，點糊了。`;
  }
  if (result) return spokenRecord(result);
  return '這是大約的度數，不能拿去配眼鏡。';
}

function back(w: Wizard): Wizard {
  if (w.step === 'card') return { ...w, step: 'prep' };
  if (w.step === 'distance') return { ...w, step: 'card' };
  if (w.step === 'cover') return w.eye === 'OS' ? { ...w, eye: 'OD', step: 'near' } : { ...w, step: 'distance' };
  if (w.step === 'fan') return { ...w, step: 'cover' };
  if (w.step === 'far') {
    const key = w.meridian === 'A' ? 'trialsA' : 'trialsB';
    const list = w.eyes[w.eye][key];
    if (list.length) return { ...w, eyes: { ...w.eyes, [w.eye]: { ...w.eyes[w.eye], [key]: list.slice(0, -1) } } };
    if (w.meridian === 'B') return { ...w, meridian: 'A' };
    return { ...w, step: 'fan' };
  }
  if (w.step === 'near') {
    if (w.eyes[w.eye].near.length) {
      return { ...w, eyes: { ...w.eyes, [w.eye]: { ...w.eyes[w.eye], near: w.eyes[w.eye].near.slice(0, -1) } } };
    }
    return { ...w, step: 'far', meridian: 'B' };
  }
  if (w.step === 'done') return { ...w, step: 'near', eye: 'OS' };
  return w;
}

function Screen({
  instruction,
  illustration,
  children,
  primary,
  onPrimary,
  disabled,
  testId,
  extra,
}: {
  instruction: string;
  illustration?: ReactNode;
  children?: ReactNode;
  primary: string;
  onPrimary: () => void;
  disabled?: boolean;
  testId?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="flow-fill">
      <div className="flow-scroll">
        {illustration}
        <p className="say">{instruction}</p>
        {children}
      </div>
      <div className="dock">
        <button type="button" className="btn btn-primary" data-testid={testId} disabled={disabled} onClick={onPrimary}>
          {primary}
        </button>
        {extra}
      </div>
    </div>
  );
}
