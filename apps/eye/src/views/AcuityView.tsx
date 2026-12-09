import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { optotypeHeightMm } from '../optics';
import { CalibrateCard, CmControl, navigate, Page } from '../components/ui';
import { LandoltC, TumblingE } from '../components/charts';
import { loadStore, upsertHistory } from '../storage';
import type { AcuityEye, EyeId } from '../types';

const LEVELS = [0.1, 0.125, 0.16, 0.2, 0.25, 0.32, 0.4, 0.5, 0.63, 0.8, 1.0, 1.25, 1.5];
type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function strokePx(decimal: number, distanceCm: number, pxPerMm: number): number {
  return (optotypeHeightMm(decimal, distanceCm * 10) / 5) * pxPerMm;
}

function nextDir(prev: Dir | null): Dir {
  let dir = DIRS[Math.floor(Math.random() * 4)];
  if (prev && dir === prev && Math.random() < 0.7) dir = DIRS[(DIRS.indexOf(dir) + 1) % 4];
  return dir;
}

function finishDecimal(reversals: number[], index: number, passedTop: boolean): number {
  if (reversals.length >= 4) {
    const last = reversals.slice(-4);
    const meanLog = last.reduce((sum, value) => sum + Math.log10(value), 0) / last.length;
    return 10 ** meanLog;
  }
  if (passedTop) return LEVELS[index];
  return LEVELS[index];
}

export function AcuityView() {
  const [pxPerMm, setPxPerMm] = useState(() => loadStore().pxPerMm);
  const [distanceCm, setDistanceCm] = useState(200);
  const [withGlasses, setWithGlasses] = useState(false);
  const [optotype, setOptotype] = useState<'E' | 'C'>('E');
  const [eye, setEye] = useState<EyeId>('OD');
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(5);
  const [streak, setStreak] = useState(0);
  const [lastDir, setLastDir] = useState<'harder' | 'easier' | null>(null);
  const [reversals, setReversals] = useState<number[]>([]);
  const [trials, setTrials] = useState(0);
  const [shown, setShown] = useState<Dir>('right');
  const [results, setResults] = useState<Partial<Record<EyeId, AcuityEye>>>({});
  const [note, setNote] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const idRef = useRef(crypto.randomUUID());
  const pointRef = useRef<{ x: number; y: number } | null>(null);

  const reliable = pxPerMm ? strokePx(LEVELS[index], distanceCm, pxPerMm) >= 1.25 : false;
  const size = pxPerMm ? optotypeHeightMm(LEVELS[index], distanceCm * 10) * pxPerMm : 80;

  function resetTrial(nextEye: EyeId) {
    setEye(nextEye);
    setStarted(true);
    setIndex(5);
    setStreak(0);
    setLastDir(null);
    setReversals([]);
    setTrials(0);
    setShown(nextDir(null));
    setNote(null);
    setSaved(false);
  }

  function storeEye(decimal: number, screenLimited: boolean) {
    const row: AcuityEye = {
      decimal: Number(decimal.toFixed(2)),
      logMAR: Number((-Math.log10(decimal)).toFixed(2)),
      snellen6: Math.max(6, Math.round(6 / decimal)),
      snellen20: Math.max(20, Math.round(20 / decimal)),
      distanceCm,
      withGlasses,
      optotype,
    };
    const next = { ...results, [eye]: row };
    setResults(next);
    setStarted(false);
    setNote(
      screenLimited
        ? '這個距離下螢幕畫不出更小的字，所以測到這裡為止。請改到 2 公尺以上再測一次。'
        : null,
    );
    upsertHistory({
      type: 'acuity',
      id: idRef.current,
      createdAt: new Date().toISOString(),
      eyes: next,
    });
    setSaved(true);
  }

  function answer(dir: Dir) {
    if (!started) return;
    if (pxPerMm && !reliable) {
      const previous = LEVELS[Math.max(0, index - 1)];
      storeEye(previous, true);
      return;
    }
    const correct = dir === shown;
    const nextTrials = trials + 1;
    let nextIndex = index;
    let nextStreak = streak;
    let nextLast = lastDir;
    const nextReversals = [...reversals];
    if (correct) {
      nextStreak = streak + 1;
      if (nextStreak >= 2) {
        if (lastDir === 'easier') nextReversals.push(LEVELS[index]);
        nextIndex = Math.min(LEVELS.length - 1, index + 1);
        nextStreak = 0;
        nextLast = 'harder';
        if (pxPerMm && strokePx(LEVELS[nextIndex], distanceCm, pxPerMm) < 1.25) {
          setReversals(nextReversals);
          storeEye(LEVELS[index], true);
          return;
        }
      }
    } else {
      if (lastDir === 'harder') nextReversals.push(LEVELS[index]);
      nextIndex = Math.max(0, index - 1);
      nextStreak = 0;
      nextLast = 'easier';
    }
    const passedTop = correct && nextIndex === LEVELS.length - 1 && index === LEVELS.length - 1 && nextStreak === 0;
    if (nextReversals.length >= 6 || nextTrials >= 24 || passedTop) {
      setReversals(nextReversals);
      storeEye(finishDecimal(nextReversals, nextIndex, passedTop), false);
      return;
    }
    setIndex(nextIndex);
    setStreak(nextStreak);
    setLastDir(nextLast);
    setReversals(nextReversals);
    setTrials(nextTrials);
    setShown(nextDir(shown));
  }

  if (!pxPerMm) {
    return (
      <Page title="視力" onBack={() => navigate('/')}>
        <h2>先校正螢幕</h2>
        <p>視力表的大小要對到真正的公釐，請用卡片短邊對齊。</p>
        <CalibrateCard onDone={(value) => setPxPerMm(value)} />
      </Page>
    );
  }

  const doneBoth = results.OD && results.OS;

  return (
    <Page title="視力" onBack={() => navigate('/')}>
      {!started && (
        <div className="stack">
          <p>建議距離 2 公尺。請人拿著手機，或把手機靠在遠處。一次只用一隻眼。</p>
          <CmControl value={distanceCm} onChange={setDistanceCm} min={30} max={400} />
          <div className="btn-row">
            <button type="button" className="btn btn-soft" aria-pressed={!withGlasses} onClick={() => setWithGlasses(false)}>
              裸眼
            </button>
            <button type="button" className="btn btn-soft" aria-pressed={withGlasses} onClick={() => setWithGlasses(true)}>
              戴著眼鏡
            </button>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-soft" aria-pressed={optotype === 'E'} onClick={() => setOptotype('E')}>
              視標 E
            </button>
            <button type="button" className="btn btn-soft" aria-pressed={optotype === 'C'} onClick={() => setOptotype('C')}>
              蘭氏 C
            </button>
          </div>
          {results.OD && (
            <p>
              右眼 {results.OD.decimal.toFixed(2)}（logMAR {results.OD.logMAR.toFixed(2)}，6/{results.OD.snellen6}）
            </p>
          )}
          {results.OS && (
            <p>
              左眼 {results.OS.decimal.toFixed(2)}（logMAR {results.OS.logMAR.toFixed(2)}，6/{results.OS.snellen6}）
            </p>
          )}
          {note && <p className="muted">{note}</p>}
          {!doneBoth && (
            <button type="button" className="btn btn-primary" onClick={() => resetTrial(results.OD ? 'OS' : 'OD')}>
              開始測{results.OD ? '左眼' : '右眼'}
            </button>
          )}
          {saved && <p className="muted">已存在這支手機。</p>}
        </div>
      )}
      {started && (
        <div className="stack">
          <p className="kicker">
            {eye === 'OD' ? '右眼' : '左眼'} · 請閉上{eye === 'OD' ? '左眼' : '右眼'} · {withGlasses ? '戴鏡' : '裸眼'}
          </p>
          <div
            className="chart-stage"
            style={{ minHeight: 280, borderRadius: 20 }}
            onPointerDown={(event: ReactPointerEvent) => {
              pointRef.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerUp={(event: ReactPointerEvent) => {
              const start = pointRef.current;
              if (!start) return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.hypot(dx, dy) < 40) return;
              const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
              answer(dir);
            }}
          >
            {optotype === 'E' ? <TumblingE size={Math.max(28, size)} dir={shown} /> : <LandoltC size={Math.max(28, size)} dir={shown} />}
          </div>
          <p className="muted">開口朝哪裡？可以滑，也可以按。</p>
          <div className="btn-row">
            <button type="button" className="btn btn-soft" onClick={() => answer('up')}>
              上
            </button>
            <button type="button" className="btn btn-soft" onClick={() => answer('down')}>
              下
            </button>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-soft" onClick={() => answer('left')}>
              左
            </button>
            <button type="button" className="btn btn-soft" onClick={() => answer('right')}>
              右
            </button>
          </div>
        </div>
      )}
    </Page>
  );
}
