import { useEffect, useState } from 'react';
import { HomeView, MoreView } from './views/HomeView';
import { GuideView } from './views/GuideView';
import { HistoryDetail, HistoryList } from './views/HistoryView';
import { RefractionView } from './views/RefractionView';
import { AcuityView } from './views/AcuityView';
import { DuochromeView } from './views/DuochromeView';
import { AmslerView } from './views/AmslerView';
import { ColorView } from './views/ColorView';

function parseHash(hash: string): { name: string; id?: string } {
  const path = (hash.replace(/^#/, '') || '/').split('?')[0];
  if (path.startsWith('/history/')) return { name: 'history-item', id: decodeURIComponent(path.slice('/history/'.length)) };
  if (path === '/more') return { name: 'more' };
  if (path === '/guide') return { name: 'guide' };
  if (path === '/history') return { name: 'history' };
  if (path === '/refraction') return { name: 'refraction' };
  if (path === '/acuity') return { name: 'acuity' };
  if (path === '/duochrome') return { name: 'duochrome' };
  if (path === '/amsler') return { name: 'amsler' };
  if (path === '/color') return { name: 'color' };
  return { name: 'home' };
}

export function App() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const titles: Record<string, string> = {
      home: 'Dr. 有光 自我驗光',
      more: '其他檢查 · Dr. 有光',
      guide: '準確度與測法 · Dr. 有光',
      history: '歷史紀錄 · Dr. 有光',
      'history-item': '結果 · Dr. 有光',
      refraction: '估計度數 · Dr. 有光',
      acuity: '視力 · Dr. 有光',
      duochrome: '紅綠測試 · Dr. 有光',
      amsler: '方格表 · Dr. 有光',
      color: '色覺 · Dr. 有光',
    };
    document.title = titles[route.name] ?? 'Dr. 有光 自我驗光';
  }, [route.name]);

  if (route.name === 'more') return <MoreView />;
  if (route.name === 'guide') return <GuideView />;
  if (route.name === 'history') return <HistoryList />;
  if (route.name === 'history-item' && route.id) return <HistoryDetail id={route.id} />;
  if (route.name === 'refraction') return <RefractionView />;
  if (route.name === 'acuity') return <AcuityView />;
  if (route.name === 'duochrome') return <DuochromeView />;
  if (route.name === 'amsler') return <AmslerView />;
  if (route.name === 'color') return <ColorView />;
  return <HomeView />;
}
