import { useState } from 'react';
import { lineLabel } from '../optics';
import {
  addText,
  confidenceLabel,
  cylinderText,
  eyeName,
  formatDExact,
  plainEyeLine,
  sphereHeadline,
  standardLine,
} from '../format';
import { renderResultCard, shareBlob } from '../exportCard';
import type { EyeId, EyeResult, RefractionRecord } from '../types';

function Detail({ eye, result }: { eye: EyeId; result?: EyeResult }) {
  if (!result) return <p className="muted">{eyeName(eye)}這次沒有測。</p>;
  if (!result.measurable) {
    return (
      <div>
        <p>{eyeName(eye)}這次看不出度數。</p>
        <ul className="notes">
          {result.notes.slice(0, 2).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    );
  }
  const head = sphereHeadline(result);
  const cyl = cylinderText(result);
  return (
    <div data-testid={`eye-${eye}`}>
      <p>
        <strong>{eyeName(eye)}</strong>
        <span className={`badge badge-${result.confidence}`} style={{ marginLeft: 8 }}>
          {confidenceLabel(result.confidence)}
        </span>
      </p>
      <p data-testid={`sphere-${eye}`}>
        {head.kicker} {head.degree ?? '—'} 度。{head.range}
      </p>
      <p data-testid={`cyl-${eye}`}>
        散光 {cyl.degree} 度{cyl.axis ? `，軸 ${cyl.axis}` : ''}。{cyl.range}
      </p>
      <p data-testid={`add-${eye}`}>{addText(result)}</p>
      <p className="rx-line" data-testid={`std-${eye}`}>
        {standardLine(result)}
      </p>
      <ul className="clean">
        {result.meridians.map((m) => (
          <li key={m.hour}>
            {lineLabel(m.hour)}：
            {m.distanceCm == null
              ? '沒有資料'
              : m.censored
                ? `到 ${Math.round(m.distanceCm)} 公分還清楚`
                : `${Math.round(m.distanceCm)} 公分（${m.diopter == null ? '—' : formatDExact(m.diopter)}）`}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ResultBody({ record }: { record: RefractionRecord }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  async function onExport() {
    try {
      const blob = await renderResultCard(record);
      const url = URL.createObjectURL(blob);
      setPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      try {
        await shareBlob(blob, `dr-youguang-${record.createdAt.slice(0, 10)}.png`);
        setExportNote('可以分享，或長按圖片儲存。');
      } catch (err) {
        if (!(err instanceof Error) || err.name !== 'AbortError') setExportNote('可以長按圖片儲存。');
      }
    } catch (err) {
      setExportNote(err instanceof Error ? err.message : '無法輸出圖片');
    }
  }

  return (
    <div className="stack">
      <p className="plain-result" data-testid="oral-OD">
        {plainEyeLine('OD', record.eyes.OD)}
      </p>
      <p className="plain-result" data-testid="oral-OS">
        {plainEyeLine('OS', record.eyes.OS)}
      </p>
      <p className="accuracy-note">這是大約的度數，常常會差 50 度左右，不能拿去配眼鏡。</p>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen((value) => !value)} data-testid="details-toggle">
        {open ? '收起詳細數據' : '詳細數據'}
      </button>
      {open && (
        <section className="card stack">
          <Detail eye="OD" result={record.eyes.OD} />
          <Detail eye="OS" result={record.eyes.OS} />
        </section>
      )}
      <button type="button" className="btn btn-primary" onClick={onExport}>
        儲存圖片
      </button>
      {exportNote && <p className="muted">{exportNote}</p>}
      {preview && <img className="export-preview" src={preview} alt="度數結果，可長按儲存" />}
    </div>
  );
}
