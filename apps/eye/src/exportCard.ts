import { lineLabel } from './optics';
import { addText, cylinderText, eyeName, formatDExact, oralPhrase, sphereHeadline, standardLine } from './format';
import type { EyeId, EyeResult, RefractionRecord } from './types';

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lineHeight: number) {
  const chars = [...text];
  let line = '';
  let yy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > max && line) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lineHeight;
}

function paintEye(
  ctx: CanvasRenderingContext2D,
  eye: EyeId,
  result: EyeResult | undefined,
  x: number,
  y: number,
  width: number,
) {
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = '#e3dcd0';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, result?.measurable ? 430 : 160, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1a2332';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(eyeName(eye), x + 28, y + 48);
  if (!result) {
    ctx.fillStyle = '#5c6772';
    ctx.font = '400 26px sans-serif';
    ctx.fillText('這次沒有測量', x + 28, y + 96);
    return 180;
  }
  if (!result.measurable) {
    ctx.fillStyle = '#8d2f2f';
    ctx.font = '600 32px sans-serif';
    ctx.fillText('無法估計度數', x + 28, y + 110);
    return 180;
  }
  const head = sphereHeadline(result);
  const cyl = cylinderText(result);
  ctx.fillStyle = '#0c6b66';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(head.kicker, x + 28, y + 92);
  ctx.fillStyle = '#1a2332';
  ctx.font = '700 78px sans-serif';
  const degree = head.degree == null ? '—' : String(head.degree);
  ctx.fillText(degree, x + 28, y + 180);
  const dw = ctx.measureText(degree).width;
  ctx.font = '600 28px sans-serif';
  ctx.fillText('度', x + 40 + dw, y + 180);
  ctx.fillStyle = '#5c6772';
  ctx.font = '400 24px sans-serif';
  ctx.fillText(head.range, x + 28, y + 220);
  ctx.fillStyle = '#1a2332';
  ctx.font = '600 28px sans-serif';
  const cylLine =
    cyl.degree === 0 ? `散光 ${cyl.range}` : `散光 ${cyl.degree} 度${cyl.axis ? ` · 軸 ${cyl.axis}` : ''}`;
  ctx.fillText(cylLine, x + 28, y + 268);
  ctx.font = '400 24px sans-serif';
  ctx.fillStyle = '#5c6772';
  ctx.fillText(cyl.degree === 0 ? '' : cyl.range, x + 28, y + 304);
  ctx.fillStyle = '#1a2332';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(`老花 ${addText(result)}`, x + 28, y + 348);
  ctx.font = '400 22px sans-serif';
  ctx.fillStyle = '#1a2332';
  wrap(ctx, standardLine(result), x + 28, y + 390, width - 56, 28);
  return 450;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderResultCard(record: RefractionRecord): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('無法繪製圖片');
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0c6b66';
  ctx.fillRect(0, 0, canvas.width, 16);
  ctx.fillStyle = '#0c6b66';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('Dr. 有光 自我驗光', 64, 90);
  ctx.fillStyle = '#1a2332';
  ctx.font = '700 64px sans-serif';
  ctx.fillText('估計度數', 64, 170);
  ctx.fillStyle = '#8a5a12';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('篩檢估計 · 不是配鏡處方', 64, 220);
  ctx.fillStyle = '#5c6772';
  ctx.font = '400 24px sans-serif';
  const when = new Date(record.createdAt);
  const date = Number.isNaN(when.getTime())
    ? record.createdAt
    : `${when.getFullYear()}/${when.getMonth() + 1}/${when.getDate()} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
  ctx.fillText(`${date} · ${record.age} 歲`, 64, 262);

  let y = 300;
  (['OD', 'OS'] as EyeId[]).forEach((id) => {
    const result = record.eyes[id];
    const h = paintEye(ctx, id, result, 48, y, 984);
    if (result?.measurable) {
      ctx.fillStyle = '#5c6772';
      ctx.font = '400 22px sans-serif';
      const oral = oralPhrase(result);
      y += 20;
      y = wrap(ctx, oral, 76, y + h - 30, 920, 30);
      result.meridians.forEach((m) => {
        const detail = m.censored
          ? `${lineLabel(m.hour)}：到 ${m.distanceCm ?? '—'} cm 仍清楚`
          : `${lineLabel(m.hour)}：${m.distanceCm?.toFixed(0) ?? '—'} cm（${m.diopter == null ? '—' : formatDExact(m.diopter)}）`;
        ctx.fillText(detail, 76, y);
        y += 30;
      });
      y += 28;
    } else {
      y += h + 24;
    }
  });

  ctx.fillStyle = '#5c6772';
  ctx.font = '400 22px sans-serif';
  const foot =
    '度數只存在你的手機。這不是醫療診斷，也不能直接配鏡。請眼科醫師或驗光師驗光。近視 300 度 = −3.00 D。角度用 °，不要和「度」搞混。';
  wrap(ctx, foot, 64, Math.min(y + 10, 1760), 950, 32);
  ctx.fillStyle = '#0c6b66';
  ctx.fillRect(0, 1904, canvas.width, 16);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('無法輸出圖片');
  return blob;
}

export async function shareBlob(blob: Blob, filename: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: 'Dr. 有光 自我驗光',
      text: '這是自我篩檢估計，不是處方。',
    });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

