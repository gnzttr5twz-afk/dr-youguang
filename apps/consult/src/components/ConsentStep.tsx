export function ConsentStep({ checked, onChange, onContinue }: { checked: boolean; onChange: (value: boolean) => void; onContinue: () => void }) {
  return (
    <section className="panel narrow">
      <p className="eyebrow">診所內部工具</p>
      <h1>開始一次當面諮詢</h1>
      <p>
        這個畫面給醫師和客戶一起看。正面、側面會在這台裝置的瀏覽器裡分析，用來討論比例、注射點和參考劑量。預設不會把照片上傳或存到伺服器。
      </p>
      <ul className="plain">
        <li>特徵點、建議點和本地模擬都在本機完成。</li>
        <li>只有另外勾選雲端高品質模擬時，照片才會送到診所設定的伺服器。</li>
        <li>按「清除本次」或關閉分頁，就會清掉這次的照片與計畫。</li>
      </ul>
      <label className="check consent">
        <input data-testid="consent-checkbox" type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        <span>我是診所醫護人員，已向當事人說明並取得本次影像使用同意。我了解建議只供討論，臨床決定由執行醫師負責。</span>
      </label>
      <button type="button" className="primary" data-testid="consent-continue" disabled={!checked} onClick={onContinue}>
        開始本次諮詢
      </button>
    </section>
  );
}
