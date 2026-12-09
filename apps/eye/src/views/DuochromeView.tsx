import { useState } from 'react';
import { optotypeHeightMm } from '../optics';
import { CalibrateCard, navigate, Page } from '../components/ui';
import { TumblingE } from '../components/charts';
import { loadStore, upsertHistory } from '../storage';

export function DuochromeView() {
  const [pxPerMm, setPxPerMm] = useState(() => loadStore().pxPerMm);
  const [choice, setChoice] = useState<'red' | 'green' | 'equal' | null>(null);
  const distanceCm = 200;
  const decimal = 0.5;
  const size = pxPerMm ? Math.max(36, optotypeHeightMm(decimal, distanceCm * 10) * pxPerMm) : 72;

  if (!pxPerMm) {
    return (
      <Page title="紅綠測試" onBack={() => navigate('/')}>
        <h2>先校正螢幕</h2>
        <CalibrateCard onDone={setPxPerMm} />
      </Page>
    );
  }

  function pick(next: 'red' | 'green' | 'equal') {
    setChoice(next);
    upsertHistory({
      type: 'duochrome',
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      choice: next,
      withGlasses: true,
      distanceCm,
    });
  }

  const message =
    choice === 'red'
      ? '紅較清楚：若你正戴著遠用眼鏡，多半是矯正不足，近視可能還要再深一點。口訣是「紅較清，通常還要再減」。'
      : choice === 'green'
        ? '綠較清楚：可能近視矯過頭（鏡片太深），或遠視矯正不夠。'
        : choice === 'equal'
          ? '兩邊差不多：以這個粗略測試來看，沒有明顯偏向。'
          : null;

  return (
    <Page title="紅綠測試" onBack={() => navigate('/')}>
      <div className="stack">
        <p>請戴上平常的遠用眼鏡，距離大約 2 公尺。看哪一邊的 E 比較黑、比較清楚。螢幕顏色不是臨床用的紅綠濾鏡，只能當提示。</p>
        <div className="split">
          <div className="split-red e-wrap">
            <TumblingE size={size} dir="right" />
          </div>
          <div className="split-green e-wrap">
            <TumblingE size={size} dir="right" />
          </div>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-soft" onClick={() => pick('red')}>
            紅較清楚
          </button>
          <button type="button" className="btn btn-soft" onClick={() => pick('equal')}>
            差不多
          </button>
          <button type="button" className="btn btn-soft" onClick={() => pick('green')}>
            綠較清楚
          </button>
        </div>
        {message && <div className="disclaimer">{message}</div>}
      </div>
    </Page>
  );
}
