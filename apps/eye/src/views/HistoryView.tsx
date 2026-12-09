import { useState } from 'react';
import { navigate, Page } from '../components/ui';
import { eyeName, oralPhrase } from '../format';
import { deleteHistory, loadStore } from '../storage';
import { ResultBody } from './ResultBody';
import type { HistoryItem, RefractionRecord } from '../types';

function summary(item: HistoryItem): string {
  if (item.type === 'refraction') {
    const parts = (['OD', 'OS'] as const)
      .map((eye) => {
        const result = item.eyes[eye];
        if (!result) return `${eyeName(eye)}未測`;
        if (!result.measurable) return `${eyeName(eye)}無法估計`;
        return `${eyeName(eye)} ${oralPhrase(result)}`;
      })
      .join(' · ');
    return parts;
  }
  if (item.type === 'acuity') {
    return (['OD', 'OS'] as const)
      .map((eye) => {
        const row = item.eyes[eye];
        return row ? `${eyeName(eye)} ${row.decimal.toFixed(2)}` : `${eyeName(eye)}未測`;
      })
      .join(' · ');
  }
  if (item.type === 'duochrome') {
    const word = item.choice === 'red' ? '紅較清' : item.choice === 'green' ? '綠較清' : '兩邊差不多';
    return `紅綠測試 · ${word}`;
  }
  if (item.type === 'amsler') {
    const n = (item.eyes.OD?.marked ?? 0) + (item.eyes.OS?.marked ?? 0);
    return n ? `方格表 · 標了 ${n} 格` : '方格表 · 沒有標註';
  }
  if (item.demoFailed) return '色覺 · 示範圖未完成';
  return `色覺 · ${item.correct}/${item.total}`;
}

function titleOf(item: HistoryItem): string {
  if (item.type === 'refraction') return '度數估計';
  if (item.type === 'acuity') return '視力';
  if (item.type === 'duochrome') return '紅綠測試';
  if (item.type === 'amsler') return '方格表';
  return '色覺';
}

export function HistoryList() {
  const items = loadStore().history;
  return (
    <Page title="歷史紀錄" onBack={() => navigate('/')}>
      {items.length === 0 ? (
        <p className="muted">還沒有紀錄。做完一次估計就會存在這支手機。</p>
      ) : (
        <div className="stack">
          {items.map((item) => (
            <button key={item.id} type="button" className="history-item" onClick={() => navigate(`/history/${item.id}`)}>
              <strong>{titleOf(item)}</strong>
              <span className="muted">{new Date(item.createdAt).toLocaleString('zh-TW', { hour12: false })}</span>
              <span>{summary(item)}</span>
            </button>
          ))}
        </div>
      )}
    </Page>
  );
}

export function HistoryDetail({ id }: { id: string }) {
  const [item, setItem] = useState<HistoryItem | undefined>(() => loadStore().history.find((row) => row.id === id));
  if (!item) {
    return (
      <Page title="紀錄" onBack={() => navigate('/history')}>
        <p>找不到這筆紀錄。</p>
      </Page>
    );
  }
  return (
    <Page
      title={titleOf(item)}
      onBack={() => navigate('/history')}
      extra={
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            deleteHistory(item.id);
            setItem(undefined);
            navigate('/history');
          }}
        >
          刪除
        </button>
      }
    >
      {item.type === 'refraction' ? <ResultBody record={item as RefractionRecord} /> : <GenericDetail item={item} />}
    </Page>
  );
}

function GenericDetail({ item }: { item: Exclude<HistoryItem, RefractionRecord> }) {
  return (
    <div className="card">
      <p>{summary(item)}</p>
      <p className="muted">{new Date(item.createdAt).toLocaleString('zh-TW', { hour12: false })}</p>
      {item.type === 'duochrome' && (
        <p>
          {item.choice === 'red'
            ? '紅較清楚：若正戴著遠用眼鏡，可能還有一點近視沒被矯正（矯正不足）。'
            : item.choice === 'green'
              ? '綠較清楚：可能近視矯過頭，或遠視矯正不足。'
              : '兩邊差不多：以這個粗略測試來看，沒有明顯的紅或綠偏。'}
        </p>
      )}
      {item.type === 'amsler' && <p>若格子發彎、缺角或有一塊暗掉，請盡快讓眼科醫師檢查。這不是診斷。</p>}
      {item.type === 'color' && (
        <p>
          {item.demoFailed
            ? '示範圖沒有看清，這次不採用。'
            : item.correct === item.total
              ? '這幾張都答對。螢幕色點不能排除輕微色覺異常。'
              : '有答錯。可能是色覺差異，也可能是亮度或螢幕色偏。建議做正式檢查。'}
        </p>
      )}
      {item.type === 'acuity' && (
        <ul className="clean">
          {( ['OD', 'OS'] as const).map((eye) => {
            const row = item.eyes[eye];
            if (!row) return <li key={eye}>{eyeName(eye)}未測</li>;
            return (
              <li key={eye}>
                {eyeName(eye)} 小數 {row.decimal.toFixed(2)} · logMAR {row.logMAR.toFixed(2)} · 6/{row.snellen6} · 20/
                {row.snellen20}
                {row.withGlasses ? '（戴鏡）' : '（裸眼）'} · {row.distanceCm} cm
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
