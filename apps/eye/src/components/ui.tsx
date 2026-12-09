import { useMemo, useState, type ReactNode } from 'react';
import { CARD_HEIGHT_MM, CARD_WIDTH_MM } from '../optics';
import { loadStore, setCalibration } from '../storage';
import { ThemeButton } from '../theme';

export function Mark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="var(--accent-soft)" />
      <path
        d="M24 8v3.5M24 36.5V40M8 24h3.5M36.5 24H40M12.2 12.2l2.4 2.4M33.4 33.4l2.4 2.4M35.8 12.2l-2.4 2.4M14.6 33.4l-2.4 2.4"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="9" fill="none" stroke="var(--accent)" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="3.2" fill="var(--accent)" />
    </svg>
  );
}

export function Page({
  title,
  onBack,
  children,
  extra,
}: {
  title: string;
  onBack?: () => void;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className="page">
      <header className="topbar">
        {onBack ? (
          <button type="button" className="icon-btn" onClick={onBack}>
            返回
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
        <div className="topbar-title">{title}</div>
        {extra ?? <ThemeButton />}
      </header>
      <div className="main">{children}</div>
    </div>
  );
}

export function navigate(path: string) {
  const next = path.startsWith('#') ? path : `#${path}`;
  if (location.hash === next) return;
  location.hash = next;
}

export function CmControl({
  value,
  onChange,
  min = 8,
  max = 300,
  quiet = false,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  quiet?: boolean;
}) {
  const bump = (delta: number) => onChange(Math.min(max, Math.max(min, Math.round(value + delta))));
  return (
    <div className="stack">
      {!quiet && (
        <div className="cm-readout" data-testid="cm-value" style={{ fontSize: 28, textAlign: 'center' }}>
          {Math.round(value)} 公分
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="btn btn-soft" onClick={() => bump(-10)}>
          −10
        </button>
        <button type="button" className="btn btn-soft" onClick={() => bump(-1)} data-testid="cm-dec">
          −1
        </button>
        <button type="button" className="btn btn-soft" onClick={() => bump(1)} data-testid="cm-inc">
          +1
        </button>
        <button type="button" className="btn btn-soft" onClick={() => bump(10)}>
          +10
        </button>
      </div>
      <input
        data-testid="cm-range"
        type="range"
        min={min}
        max={max}
        step={1}
        value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label="距離公分"
      />
    </div>
  );
}

export function CalibrateCard({ onDone, simple = false }: { onDone: (pxPerMm: number) => void; simple?: boolean }) {
  const saved = loadStore().pxPerMm;
  const maxPx = Math.max(120, Math.min(window.innerWidth - 36, 520));
  const [edge, setEdge] = useState<'short' | 'long'>('short');
  const mm = edge === 'short' ? CARD_HEIGHT_MM : CARD_WIDTH_MM;
  const [barPx, setBarPx] = useState(() => {
    if (saved) return Math.min(maxPx, Math.max(80, saved * CARD_HEIGHT_MM));
    return Math.min(maxPx, Math.round(window.innerWidth * 0.72));
  });
  const pxPerMm = barPx / mm;
  const implied = window.innerWidth / pxPerMm;
  const odd = implied < 58 || implied > 110;
  const longFits = window.innerWidth / pxPerMm > CARD_WIDTH_MM + 6;

  const help = useMemo(
    () =>
      edge === 'short'
        ? '把健保卡、身分證或信用卡的短邊，平貼著螢幕，對齊這條線的兩端。短邊是 53.98 mm。'
        : '把卡片的長邊對齊這條線。長邊是 85.60 mm。手機若比卡片窄，請改回短邊。',
    [edge],
  );

  return (
    <div className="stack">
      {!simple && <p>{help}</p>}
      <div className="cal-wrap">
        <div className="cal-bar" style={{ width: barPx }} data-testid="cal-bar">
          <span className="cal-end" />
          <span className="cal-line" />
          <span className="cal-end" />
        </div>
      </div>
      <input
        data-testid="cal-range"
        type="range"
        min={80}
        max={maxPx}
        value={Math.min(maxPx, barPx)}
        onChange={(e) => setBarPx(Number(e.target.value))}
        aria-label="調整線的長度"
      />
      {!simple && (
        <p className="muted">
          1 mm ≈ {pxPerMm.toFixed(2)} px。依這條線估算，螢幕寬度約 {implied.toFixed(0)} mm。
        </p>
      )}
      {odd && (
        <div className="disclaimer">
          這個大小和一般手機差很多。卡片請貼著螢幕，不要懸空，兩端對齊線的兩頭後再確認。
        </div>
      )}
      {!simple && longFits && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            const next = edge === 'short' ? 'long' : 'short';
            const nextMm = next === 'short' ? CARD_HEIGHT_MM : CARD_WIDTH_MM;
            setBarPx(Math.min(maxPx, pxPerMm * nextMm));
            setEdge(next);
          }}
        >
          {edge === 'short' ? '改對齊長邊' : '改對齊短邊'}
        </button>
      )}
      {!simple && saved && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onDone(saved)}
          data-testid="cal-reuse"
        >
          沿用上次的校正
        </button>
      )}
      <button
        type="button"
        className="btn btn-primary"
        data-testid="cal-next"
        onClick={() => {
          setCalibration(pxPerMm);
          onDone(pxPerMm);
        }}
      >
        對好了
      </button>
    </div>
  );
}
