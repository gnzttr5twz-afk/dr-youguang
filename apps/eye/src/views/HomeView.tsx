import { Mark, navigate } from '../components/ui';
import { loadSpeak, unlockGuidance } from '../speech';
import { ThemeButton } from '../theme';

export function HomeView() {
  return (
    <div className="home">
      <div className="home-top">
        <ThemeButton />
      </div>
      <div className="brand-lock">
        <Mark />
        <div>
          <p className="brand-name">Dr. 有光</p>
          <h1>自我驗光</h1>
        </div>
      </div>
      <p className="lede">用手機估一下近視和散光大概幾度。測出來的數字不能拿去配眼鏡。</p>
      <button
        type="button"
        className="btn btn-primary btn-xl"
        data-testid="start-refraction"
        onClick={() => {
          if (loadSpeak()) unlockGuidance('先告訴我年紀。請把眼鏡拿下來。');
          navigate('/refraction');
        }}
      >
        開始測度數
      </button>
      <div className="link-row">
        <button type="button" className="text-btn" onClick={() => navigate('/more')}>
          其他檢查
        </button>
      </div>
    </div>
  );
}

export function MoreView() {
  return (
    <div className="home">
      <button type="button" className="text-btn" onClick={() => navigate('/')}>
        返回
      </button>
      <h1>其他檢查</h1>
      <p className="muted">這些不是量度數。做完可以回首頁。</p>
      <div className="stack">
        <button type="button" className="tile" onClick={() => navigate('/acuity')}>
          視力
          <span>看 E 開口朝哪</span>
        </button>
        <button type="button" className="tile" onClick={() => navigate('/duochrome')}>
          紅綠
          <span>現在的眼鏡會不會太深或太淺</span>
        </button>
        <button type="button" className="tile" onClick={() => navigate('/amsler')}>
          方格表
          <span>看格子有沒有變彎</span>
        </button>
        <button type="button" className="tile" onClick={() => navigate('/color')}>
          色覺
          <span>看不看得出圖裡的數字</span>
        </button>
        <button type="button" className="tile" onClick={() => navigate('/history')}>
          以前的結果
          <span>存在這支手機裡</span>
        </button>
        <button type="button" className="tile" onClick={() => navigate('/guide')}>
          準確度說明
          <span>這個方法的限制</span>
        </button>
      </div>
    </div>
  );
}
