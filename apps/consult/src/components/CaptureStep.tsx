import type { PhotoSlot } from "../state/session";
import type { PhotoView } from "../types";

export function CaptureStep({
  front,
  side,
  modelStatus,
  modelError,
  photoError,
  onFile,
  onSamples,
  onRetryModel,
  onContinue,
}: {
  front: PhotoSlot | null;
  side: PhotoSlot | null;
  modelStatus: string;
  modelError: string | null;
  photoError: string | null;
  onFile: (view: PhotoView, file: File) => void;
  onSamples: () => void;
  onRetryModel: () => void;
  onContinue: () => void;
}) {
  return (
    <section className="panel">
      <h1>正面與側面</h1>
      <p>光線均勻、頭髮後梳、表情放鬆。側面盡量水平。可拍照或從相簿選 JPEG、PNG。</p>
      <div className="photo-grid">
        <PhotoCard label="正面" view="front" photo={front} onFile={onFile} />
        <PhotoCard label="側面" view="side" photo={side} onFile={onFile} />
      </div>
      <div className="row-actions">
        <button type="button" className="primary" data-testid="load-samples" onClick={onSamples}>
          載入示範合成人像
        </button>
        <p className="fine">示範人像是合成影像，不是真實個案，只用來熟悉操作。</p>
      </div>
      <p className="status">
        {modelStatus === "loading" ? "正在載入面部特徵模型…" : null}
        {modelStatus === "ready" ? "特徵模型已就緒。" : null}
        {modelStatus === "error" ? `特徵模型無法載入，仍可手動放點。${modelError ?? ""}` : null}
        {modelStatus === "error" ? (
          <button type="button" className="text" onClick={onRetryModel}>
            重試
          </button>
        ) : null}
      </p>
      {photoError ? <p className="caution">{photoError}</p> : null}
      {!side ? <p className="note">建議補上側面，才能看 E-line、鼻唇頷與下巴投影。</p> : null}
      <div className="actionbar">
        <button type="button" className="primary" data-testid="goto-plan" disabled={!front && !side} onClick={onContinue}>
          進入規劃
        </button>
      </div>
    </section>
  );
}

function PhotoCard({
  label,
  view,
  photo,
  onFile,
}: {
  label: string;
  view: PhotoView;
  photo: PhotoSlot | null;
  onFile: (view: PhotoView, file: File) => void;
}) {
  return (
    <article
      className="photo-card"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files?.[0];
        if (file) onFile(view, file);
      }}
    >
      <h2>{label}</h2>
      {photo ? <img src={photo.url} alt={`${label}預覽`} /> : <div className="placeholder">尚未選擇</div>}
      <p className="fine">{statusText(photo)}</p>
      <div className="row-actions">
        <label className="file-btn">
          開啟相機
          <input
            data-testid={`camera-${view}`}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onFile(view, file);
            }}
          />
        </label>
        <label className="file-btn">
          從相簿
          <input
            data-testid={`file-${view}`}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onFile(view, file);
            }}
          />
        </label>
      </div>
    </article>
  );
}

function statusText(photo: PhotoSlot | null) {
  if (!photo) return "可拖放圖片到這裡。";
  if (photo.landmarkStatus === "pending") return "正在偵測特徵點…";
  if (photo.landmarkStatus === "ok") return "已偵測特徵點。";
  if (photo.landmarkStatus === "unreliable") return "自動特徵和照片對不太起來，規劃頁可改手動標定。";
  return "沒有偵測到完整的臉。可以重拍，或到規劃頁手動放點。";
}
