import { useEffect, useState } from "react";
import { renderSheet, type SheetModel } from "../lib/exportSheet";
import { canvasToBlob, downloadBlob } from "../lib/images";
import { selectPoints } from "../lib/plan";
import { useSession } from "../state/session";

export function ExportStep() {
  const { state, setPhysicianName, setClientRef } = useSession();
  const [preview, setPreview] = useState("");
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setBusy(true);
        const selected = selectPoints({
          points: state.points,
          rules: state.rules,
          groups: state.groups,
          dismissed: state.dismissed,
          hasFront: Boolean(state.front),
          hasSide: Boolean(state.side),
        });
        const model: SheetModel = {
          front: state.front?.image ?? null,
          side: state.side?.image ?? null,
          simFront: await loadOptional(state.sims.front),
          simSide: await loadOptional(state.sims.side),
          frontPoints: selected.visible.filter((point) => point.view === "front"),
          sidePoints: selected.visible.filter((point) => point.view === "side"),
          rules: state.rules,
          counted: selected.counted,
          groups: state.groups,
          physicianName: state.physicianName,
          clientRef: state.clientRef,
          dateLabel: formatToday(),
        };
        const sheet = await renderSheet(model);
        if (cancel) return;
        setCanvas(sheet);
        setPreview(sheet.toDataURL("image/jpeg", 0.86));
        setBusy(false);
      })();
    }, 80);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [state.front, state.side, state.sims, state.points, state.rules, state.groups, state.dismissed, state.physicianName, state.clientRef]);

  async function downloadPng() {
    if (!canvas) return;
    downloadBlob(await canvasToBlob(canvas, "image/png"), fileName("png"));
  }

  async function downloadPdf() {
    if (!canvas) return;
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pageWidth, pageHeight);
    pdf.save(fileName("pdf"));
  }

  return (
    <section className="panel">
      <div className="section-head">
        <h1>諮詢摘要</h1>
        <p>一頁給客戶看的討論紀錄。簽名欄留白，請當面簽名。不要把身分證字號寫進客戶代號。</p>
      </div>
      <div className="meta-grid">
        <label>
          醫師姓名
          <input value={state.physicianName} onChange={(event) => setPhysicianName(event.target.value)} placeholder="可留白，摘要上再手寫" />
        </label>
        <label>
          客戶代號
          <input value={state.clientRef} onChange={(event) => setClientRef(event.target.value)} placeholder="選填，勿填身分證字號" />
        </label>
      </div>
      {busy ? <p className="status">正在排版摘要…</p> : null}
      {preview ? <img className="sheet" data-testid="sheet-preview" src={preview} alt="諮詢摘要預覽" /> : null}
      <div className="actionbar">
        <button type="button" data-testid="download-png" disabled={!canvas} onClick={() => void downloadPng()}>
          下載 PNG
        </button>
        <button type="button" className="primary" data-testid="download-pdf" disabled={!canvas} onClick={() => void downloadPdf()}>
          下載 PDF
        </button>
      </div>
    </section>
  );
}

function loadOptional(url: string | null) {
  if (!url) return Promise.resolve(null);
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function formatToday() {
  const date = new Date();
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function fileName(ext: string) {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  return `Dr有光-諮詢摘要-${stamp}.${ext}`;
}
