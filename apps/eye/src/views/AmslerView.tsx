import { useMemo, useState } from 'react';
import { arcminToMm } from '../optics';
import { navigate, Page } from '../components/ui';
import { loadStore, upsertHistory } from '../storage';
import type { EyeId } from '../types';

const N = 10;

export function AmslerView() {
  const pxPerMm = loadStore().pxPerMm;
  const [eye, setEye] = useState<EyeId>('OD');
  const [marks, setMarks] = useState<Record<EyeId, number[]>>({ OD: [], OS: [] });
  const [saved, setSaved] = useState(false);
  const cell = useMemo(() => {
    const ideal = pxPerMm ? arcminToMm(60, 300) * pxPerMm : 34;
    const max = Math.min(window.innerWidth - 28, 420);
    return Math.max(26, Math.min(ideal, max / N));
  }, [pxPerMm]);

  function toggle(index: number) {
    setMarks((prev) => {
      const list = prev[eye];
      const next = list.includes(index) ? list.filter((n) => n !== index) : [...list, index];
      return { ...prev, [eye]: next };
    });
    setSaved(false);
  }

  function save() {
    upsertHistory({
      type: 'amsler',
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      eyes: {
        OD: { marked: marks.OD.length },
        OS: { marked: marks.OS.length },
      },
    });
    setSaved(true);
  }

  return (
    <Page title="方格表" onBack={() => navigate('/')}>
      <div className="stack">
        <p>距離約 30 公分，看正中央的紅點。有老花請戴近用眼鏡。若某格發彎、缺掉或變暗，點一下記下來。這不是診斷。</p>
        <div className="btn-row">
          <button type="button" className="btn btn-soft" aria-pressed={eye === 'OD'} onClick={() => setEye('OD')}>
            右眼（閉上左眼）
          </button>
          <button type="button" className="btn btn-soft" aria-pressed={eye === 'OS'} onClick={() => setEye('OS')}>
            左眼（閉上右眼）
          </button>
        </div>
        <div style={{ position: 'relative', width: cell * N, margin: '0 auto' }}>
          <div className="amsler" style={{ gridTemplateColumns: `repeat(${N}, ${cell}px)`, width: cell * N, height: cell * N }}>
            {Array.from({ length: N * N }, (_, index) => (
              <button
                key={index}
                type="button"
                className={marks[eye].includes(index) ? 'on' : ''}
                aria-label={`格子 ${index + 1}`}
                onClick={() => toggle(index)}
              />
            ))}
          </div>
          <div className="amsler-dot" />
        </div>
        <p className="muted">
          {eye === 'OD' ? '右眼' : '左眼'}標了 {marks[eye].length} 格。
          {!pxPerMm && ' 尚未校正螢幕，格子大小是大約的。'}
        </p>
        <button type="button" className="btn btn-primary" onClick={save}>
          儲存這次紀錄
        </button>
        {saved && <p className="muted">已存在這支手機。若有變形或缺損，請讓眼科醫師看。</p>}
        {(marks.OD.length > 0 || marks.OS.length > 0) && (
          <div className="disclaimer">
            <strong>有標註不代表確診。</strong>
            格子變形、中心暗點或直線變彎，都應該給眼科檢查，不要自己判斷。
          </div>
        )}
      </div>
    </Page>
  );
}
