import { useRef } from 'react';
import { FAR_STROKE_ARCMIN, arcminToMm, lineLabel, type Hour } from '../optics';

export function Grating({
  hour,
  distanceMm,
  pxPerMm,
}: {
  hour: Hour;
  distanceMm: number;
  pxPerMm: number;
}) {
  const strokeMm = arcminToMm(FAR_STROKE_ARCMIN, Math.max(80, distanceMm));
  const natural = strokeMm * pxPerMm;
  const strokePx = Math.max(1.35, natural);
  const period = strokePx * 2;
  const turn = (hour % 12) * 30;
  return (
    <div className="grating-wrap" aria-hidden="true">
      <div
        className="grating"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, #141414 0 ${strokePx}px, #ffffff ${strokePx}px ${period}px)`,
          transform: `rotate(${turn}deg)`,
        }}
      />
      <div className="fix-dot" />
      {natural < 1.35 && <p className="chart-note">線條已略為加粗，避免比螢幕像素還細。</p>}
    </div>
  );
}

function hourPoint(hour: number, radius: number) {
  const a = (hour % 12) * 30 * (Math.PI / 180);
  return { x: 50 + radius * Math.sin(a), y: 50 - radius * Math.cos(a) };
}

const FAN_HOURS: Hour[] = [6, 1, 2, 3, 4, 5];

export function FanChart({ selected, onSelect }: { selected: Hour | null; onSelect: (hour: Hour) => void }) {
  const lock = useRef(0);
  const choose = (hour: Hour) => {
    const now = Date.now();
    if (now - lock.current < 450) return;
    lock.current = now;
    onSelect(hour);
  };
  return (
    <svg className="fan" viewBox="0 0 100 100" role="group" aria-label="散光鐘面">
      <rect width="100" height="100" fill="#ffffff" />
      <circle cx="50" cy="50" r="47" fill="#ffffff" stroke="#e6e0d6" />
      {FAN_HOURS.map((hour) => {
        const a = hourPoint(hour, 34);
        const b = hourPoint(hour + 6, 34);
        const la = hourPoint(hour, 36);
        const lb = hourPoint(hour + 6, 36);
        const active = selected === hour;
        const mark = (point: { x: number; y: number }, label: string, testId?: string) => (
          <g
            data-testid={testId}
            onPointerUp={(event) => {
              event.stopPropagation();
              event.preventDefault();
              choose(hour);
            }}
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
            }}
            style={{ cursor: 'pointer' }}
          >
            <circle cx={point.x} cy={point.y} r="8" fill={active ? '#d7efec' : '#f4f1ea'} stroke={active ? '#0c6b66' : '#d9d3c7'} strokeWidth="0.8" />
            <text x={point.x} y={point.y} textAnchor="middle" dominantBaseline="middle" fontSize="4.4" fill="#1a2332" fontWeight="700">
              {label}
            </text>
          </g>
        );
        return (
          <g
            key={hour}
            data-testid={`fan-${hour}`}
            onPointerUp={(event) => {
              event.stopPropagation();
              event.preventDefault();
              choose(hour);
            }}
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
            }}
            style={{ cursor: 'pointer', touchAction: 'manipulation' }}
          >
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="16" />
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={active ? '#0c6b66' : '#171717'}
              strokeWidth={active ? 2.2 : 1.05}
              strokeLinecap="round"
            />
            {mark(la, hour === 6 ? '6' : String(hour))}
            {mark(lb, hour === 6 ? '12' : String(hour + 6))}
          </g>
        );
      })}
      <circle cx="50" cy="50" r="1.3" fill="#0c6b66" />
    </svg>
  );
}

export function fanHint(hour: Hour | null): string {
  if (hour == null) return '點最黑、最清楚的那一組線。';
  return `你選的是${lineLabel(hour)}。若兩側有一組差不多黑，可以再偏一點。`;
}

export function TumblingE({ size, dir }: { size: number; dir: 'up' | 'down' | 'left' | 'right' }) {
  const rot = { right: 0, down: 90, left: 180, up: -90 }[dir];
  return (
    <svg width={size} height={size} viewBox="0 0 5 5" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
      <rect width="5" height="1" fill="#111" />
      <rect y="2" width="5" height="1" fill="#111" />
      <rect y="4" width="5" height="1" fill="#111" />
      <rect width="1" height="5" fill="#111" />
    </svg>
  );
}

export function LandoltC({ size, dir }: { size: number; dir: 'up' | 'down' | 'left' | 'right' }) {
  const rot = { right: 0, down: 90, left: 180, up: -90 }[dir];
  const r = 32;
  const circ = 2 * Math.PI * r;
  const gap = 20;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <g transform={`rotate(${rot} 50 50)`}>
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#111"
          strokeWidth="20"
          strokeDasharray={`${circ - gap} ${gap}`}
          strokeDashoffset={circ / 4 - gap / 2}
        />
      </g>
    </svg>
  );
}
