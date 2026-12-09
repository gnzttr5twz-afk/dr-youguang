import { useEffect, useRef, useState } from 'react';
import { navigate, Page } from '../components/ui';
import { upsertHistory } from '../storage';

interface Plate {
  digit: number;
  kind: 'demo' | 'rg';
}

const PLATES: Plate[] = [
  { digit: 8, kind: 'demo' },
  { digit: 5, kind: 'rg' },
  { digit: 2, kind: 'rg' },
  { digit: 6, kind: 'rg' },
  { digit: 3, kind: 'rg' },
  { digit: 9, kind: 'rg' },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPlate(canvas: HTMLCanvasElement, plate: Plate, salt: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = w;
  const mctx = mask.getContext('2d');
  if (!mctx) return;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, w, w);
  mctx.fillStyle = '#fff';
  mctx.font = `800 ${Math.floor(w * 0.5)}px sans-serif`;
  mctx.textAlign = 'center';
  mctx.textBaseline = 'middle';
  mctx.fillText(String(plate.digit), w / 2, w * 0.54);
  const data = mctx.getImageData(0, 0, w, w).data;
  const rng = mulberry32(plate.digit * 97 + salt + (plate.kind === 'demo' ? 3 : 11));
  const bg =
    plate.kind === 'demo'
      ? [
          [214, 196, 150],
          [186, 168, 124],
          [204, 176, 132],
        ]
      : [
          [176, 168, 96],
          [198, 184, 112],
          [154, 150, 86],
          [214, 196, 130],
        ];
  const fg =
    plate.kind === 'demo'
      ? [
          [28, 28, 28],
          [48, 48, 48],
          [16, 16, 16],
        ]
      : [
          [196, 112, 96],
          [214, 132, 108],
          [176, 92, 84],
          [224, 150, 122],
        ];
  ctx.fillStyle = '#f6f1e6';
  ctx.fillRect(0, 0, w, w);
  const cx = w / 2;
  const radius = w / 2 - 6;
  for (let i = 0; i < 1700; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * radius;
    const x = cx + Math.cos(angle) * dist;
    const y = cx + Math.sin(angle) * dist;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= w) continue;
    const on = data[(iy * w + ix) * 4] > 140;
    const pal = on ? fg : bg;
    const color = pal[Math.floor(rng() * pal.length)];
    const jitter = (rng() - 0.5) * 22;
    const r = Math.max(0, Math.min(255, color[0] + jitter));
    const g = Math.max(0, Math.min(255, color[1] + jitter * 0.8));
    const b = Math.max(0, Math.min(255, color[2] + jitter * 0.35));
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    ctx.beginPath();
    ctx.arc(x, y, 3 + rng() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function ColorView() {
  const [salt] = useState(() => Math.floor(Math.random() * 1000));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plate = PLATES[index];
  const finished = index >= PLATES.length;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !plate) return;
    drawPlate(canvas, plate, salt);
  }, [plate, salt]);

  function choose(value: number | null) {
    const next = [...answers, value];
    setAnswers(next);
    const following = index + 1;
    setIndex(following);
    if (following >= PLATES.length) {
      const demoFailed = next[0] !== PLATES[0].digit;
      const tests = PLATES.slice(1);
      const correct = tests.filter((item, i) => next[i + 1] === item.digit).length;
      upsertHistory({
        type: 'color',
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        correct,
        total: tests.length,
        demoFailed,
      });
    }
  }

  const demoFailed = answers[0] != null && answers[0] !== PLATES[0].digit;
  const correct = PLATES.slice(1).filter((item, i) => answers[i + 1] === item.digit).length;

  return (
    <Page title="色覺" onBack={() => navigate('/')}>
      <div className="stack">
        <p>這是自製的色點，不是石原氏檢查圖。請在一般室內亮度下看，不要調高對比濾鏡。它只能當粗篩。</p>
        {!finished && plate && (
          <>
            <p className="kicker">
              {index + 1} / {PLATES.length}
              {plate.kind === 'demo' ? ' · 先確認看得到' : ''}
            </p>
            <canvas ref={canvasRef} width={640} height={640} style={{ width: '100%', height: 'auto', borderRadius: 24 }} />
            <div className="digit-pad">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <button key={n} type="button" className="btn btn-soft" onClick={() => choose(n)}>
                  {n}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>
              看不到數字
            </button>
          </>
        )}
        {finished && (
          <div className="card">
            {demoFailed ? (
              <p>第一張示範圖沒有看清。請提高亮度後重測，這次結果不採用。</p>
            ) : correct === 5 ? (
              <p>五張都答對。這不能排除輕微的色覺異常，螢幕和光線都會影響。</p>
            ) : correct >= 4 ? (
              <p>錯了一張。可能是色覺差異，也可能是螢幕色偏。建議換個光線再測一次；若仍看錯，再做正式檢查。</p>
            ) : (
              <p>有多張和多數人不同。這不是診斷。若日常生活分不清紅綠，請做正式色覺檢查。</p>
            )}
            <p className="muted">
              答對 {demoFailed ? '—' : `${correct} / 5`}
            </p>
          </div>
        )}
      </div>
    </Page>
  );
}
