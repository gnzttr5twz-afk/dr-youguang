import type { InjectionPoint, Landmark, PhotoView, WarpKind } from "../types";

type Control =
  | { op: "bulge"; x: number; y: number; r: number; strength: number }
  | { op: "move"; x: number; y: number; r: number; dx: number; dy: number }
  | { op: "smooth"; x: number; y: number; rx: number; ry: number; strength: number }
  | { op: "lighten"; x: number; y: number; rx: number; ry: number; amount: number };

export function renderSimulation(opts: {
  image: HTMLImageElement;
  points: InjectionPoint[];
  landmarks: Landmark[] | null;
  intensity: number;
  doseScale: Record<string, number>;
  view: PhotoView;
  anterior?: { x: number; y: number };
}): HTMLCanvasElement {
  const iw = opts.image.naturalWidth || opts.image.width;
  const ih = opts.image.naturalHeight || opts.image.height;
  const scale = Math.min(1, 900 / Math.max(iw, ih));
  const w = Math.max(2, Math.round(iw * scale));
  const h = Math.max(2, Math.round(ih * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.drawImage(opts.image, 0, 0, w, h);
  if (!opts.points.length) return canvas;
  const controls = buildControls(opts, w, h);
  const source = ctx.getImageData(0, 0, w, h);
  let pixels = source.data;
  if (controls.some((control) => control.op === "bulge" || control.op === "move")) {
    pixels = warpPixels(pixels, w, h, controls);
  }
  if (controls.some((control) => control.op === "smooth" || control.op === "lighten")) {
    const blurred = boxBlur(boxBlur(pixels, w, h, 8), w, h, 4);
    pixels = applyPaint(pixels, blurred, w, h, controls);
  }
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
  return canvas;
}

function buildControls(
  opts: {
    points: InjectionPoint[];
    landmarks: Landmark[] | null;
    intensity: number;
    doseScale: Record<string, number>;
    view: PhotoView;
    anterior?: { x: number; y: number };
  },
  w: number,
  h: number,
) {
  const controls: Control[] = [];
  const faceW = estimateFaceW(opts.landmarks, w, h);
  const anterior = opts.anterior ?? anteriorUnit(opts.view, opts.landmarks);
  const groups = new Map<string, InjectionPoint[]>();
  for (const point of opts.points) {
    const list = groups.get(point.ruleId) ?? [];
    list.push(point);
    groups.set(point.ruleId, list);
  }
  for (const [ruleId, points] of groups) {
    const k = opts.intensity * clamp(opts.doseScale[ruleId] ?? 1, 0.25, 1.7);
    const n = Math.sqrt(points.length);
    const warp = points[0].warp;
    const at = (point: InjectionPoint) => ({ x: point.x * w, y: point.y * h });
    const addSmooth = (rx: number, ry: number, strength: number) => {
      for (const point of points) {
        const p = at(point);
        controls.push({ op: "smooth", x: p.x, y: p.y, rx, ry, strength });
      }
    };
    const addLight = (rx: number, ry: number, amount: number) => {
      for (const point of points) {
        const p = at(point);
        controls.push({ op: "lighten", x: p.x, y: p.y, rx, ry, amount });
      }
    };
    const addBulge = (radius: number, strength: number) => {
      for (const point of points) {
        const p = at(point);
        controls.push({ op: "bulge", x: p.x, y: p.y, r: radius, strength: strength / n });
      }
    };
    const addMove = (dx: number, dy: number, radius: number, dir = 1) => {
      for (const point of points) {
        const p = at(point);
        const side = point.side === "right" ? -1 : point.side === "left" ? 1 : dir;
        controls.push({
          op: "move",
          x: p.x,
          y: p.y,
          r: radius,
          dx: dx * side,
          dy,
        });
      }
    };
    switch (warp) {
      case "smooth-forehead":
        addSmooth(faceW * 0.16, faceW * 0.08, 0.72);
        addLight(faceW * 0.14, faceW * 0.07, 0.08 * k);
        if (opts.view === "front") moveLandmarks(controls, opts.landmarks, [70, 300, 105, 334], w, h, faceW, 0, -0.016 * k, 0.06);
        break;
      case "smooth-glabella":
        addSmooth(faceW * 0.08, faceW * 0.065, 0.8);
        addLight(faceW * 0.06, faceW * 0.05, 0.1 * k);
        if (opts.view === "front") moveLandmarks(controls, opts.landmarks, [107, 336], w, h, faceW, 0, -0.02 * k, 0.05);
        break;
      case "smooth-crows":
        addSmooth(faceW * 0.07, faceW * 0.05, 0.75);
        addLight(faceW * 0.055, faceW * 0.04, 0.08 * k);
        break;
      case "trough":
        addBulge(faceW * 0.05, 0.12 * k);
        addLight(faceW * 0.05, faceW * 0.032, 0.16 * k);
        addSmooth(faceW * 0.045, faceW * 0.03, 0.35);
        break;
      case "fold":
        addLight(faceW * 0.045, faceW * 0.06, 0.18 * k);
        addSmooth(faceW * 0.045, faceW * 0.06, 0.55);
        addMove(0, (-faceW * 0.01 * k) / n, faceW * 0.06, 1);
        break;
      case "cheek":
        addBulge(faceW * 0.15, 0.34 * k);
        break;
      case "temple":
        addBulge(faceW * 0.13, 0.3 * k);
        break;
      case "nose-radix":
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.04 * k, -faceW * 0.018 * k, faceW * 0.06);
        else addLight(faceW * 0.035, faceW * 0.03, 0.12 * k);
        break;
      case "nose-dorsum":
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.048 * k, -faceW * 0.006 * k, faceW * 0.06);
        else {
          addLight(faceW * 0.022, faceW * 0.09, 0.14 * k);
          pinchMidline(controls, points, w, h, faceW, 0.02 * k);
        }
        break;
      case "nose-tip":
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.045 * k, -faceW * 0.02 * k, faceW * 0.055);
        else {
          addBulge(faceW * 0.04, 0.16 * k);
          addMove(0, (-faceW * 0.012 * k) / n, faceW * 0.045, 1);
        }
        break;
      case "lips":
        addBulge(faceW * 0.1, 0.55 * k);
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.028 * k, 0, faceW * 0.07);
        break;
      case "chin":
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.055 * k, faceW * 0.006 * k, faceW * 0.1);
        else {
          addBulge(faceW * 0.08, 0.16 * k);
          addMove(0, (faceW * 0.028 * k) / n, faceW * 0.09, 1);
        }
        break;
      case "jaw":
        if (opts.view === "side") addAnterior(controls, points, w, h, anterior, faceW * 0.02 * k, faceW * 0.01 * k, faceW * 0.07);
        else addMove((-faceW * 0.032 * k) / n, (faceW * 0.01 * k) / n, faceW * 0.08);
        break;
      case "masseter":
        addMove((faceW * 0.05 * k) / n, 0, faceW * 0.14);
        break;
      default: {
        const _never: never = warp;
        void _never;
      }
    }
  }
  return controls;
}

function moveLandmarks(
  controls: Control[],
  landmarks: Landmark[] | null,
  indices: number[],
  w: number,
  h: number,
  faceW: number,
  fx: number,
  fy: number,
  radius: number,
) {
  if (!landmarks) return;
  for (const index of indices) moveOne(controls, landmarks[index], w, h, faceW, fx, fy, radius);
}

function moveOne(controls: Control[], lm: Landmark | undefined, w: number, h: number, faceW: number, fx: number, fy: number, radius: number) {
  if (!lm) return;
  controls.push({ op: "move", x: lm.x * w, y: lm.y * h, r: faceW * radius, dx: fx * faceW, dy: fy * faceW });
}

function addAnterior(
  controls: Control[],
  points: InjectionPoint[],
  w: number,
  h: number,
  anterior: { x: number; y: number },
  amount: number,
  extraY: number,
  radius: number,
) {
  const n = Math.sqrt(points.length);
  for (const point of points) {
    controls.push({
      op: "move",
      x: point.x * w,
      y: point.y * h,
      r: radius,
      dx: (anterior.x * amount) / n,
      dy: extraY / n,
    });
  }
}

function pinchMidline(controls: Control[], points: InjectionPoint[], w: number, h: number, faceW: number, amount: number) {
  const midX = points.reduce((sum, point) => sum + point.x, 0) / points.length * w;
  const midY = points.reduce((sum, point) => sum + point.y, 0) / points.length * h;
  controls.push({ op: "move", x: midX - faceW * 0.055, y: midY, r: faceW * 0.08, dx: amount * faceW, dy: 0 });
  controls.push({ op: "move", x: midX + faceW * 0.055, y: midY, r: faceW * 0.08, dx: -amount * faceW, dy: 0 });
}

function estimateFaceW(landmarks: Landmark[] | null, w: number, h: number) {
  if (landmarks?.[234] && landmarks[454]) {
    const width = Math.hypot((landmarks[234].x - landmarks[454].x) * w, (landmarks[234].y - landmarks[454].y) * h);
    if (width > w * 0.18) return width;
  }
  return w * 0.46;
}

function anteriorUnit(view: PhotoView, landmarks: Landmark[] | null) {
  if (view === "front" || !landmarks?.[1] || !landmarks[152]) return { x: 0, y: 1 };
  const sign = Math.sign(landmarks[1].x - landmarks[152].x) || -1;
  return { x: sign, y: 0 };
}

function warpPixels(src: Uint8ClampedArray, w: number, h: number, controls: Control[]) {
  const cols = 60;
  const rows = 78;
  const dxg = new Float32Array(cols * rows);
  const dyg = new Float32Array(cols * rows);
  const bulges = controls.filter((control): control is Extract<Control, { op: "bulge" }> => control.op === "bulge");
  const moves = controls.filter((control): control is Extract<Control, { op: "move" }> => control.op === "move");
  for (let j = 0; j < rows; j++) {
    const y = (j / (rows - 1)) * (h - 1);
    for (let i = 0; i < cols; i++) {
      const x = (i / (cols - 1)) * (w - 1);
      let sx = 0;
      let sy = 0;
      for (const move of moves) {
        const fall = gauss(x - move.x, y - move.y, move.r);
        sx += move.dx * fall;
        sy += move.dy * fall;
      }
      for (const bulge of bulges) {
        const fall = gauss(x - bulge.x, y - bulge.y, bulge.r);
        const strength = Math.min(0.4, bulge.strength * fall);
        sx += (x - bulge.x) * strength;
        sy += (y - bulge.y) * strength;
      }
      const index = j * cols + i;
      dxg[index] = sx;
      dyg[index] = sy;
    }
  }
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    const gy = (y / (h - 1)) * (rows - 1);
    const j0 = Math.min(rows - 2, Math.floor(gy));
    const ty = gy - j0;
    for (let x = 0; x < w; x++) {
      const gx = (x / (w - 1)) * (cols - 1);
      const i0 = Math.min(cols - 2, Math.floor(gx));
      const tx = gx - i0;
      const i00 = j0 * cols + i0;
      const sx = lerp(dxg[i00], dxg[i00 + 1], dxg[i00 + cols], dxg[i00 + cols + 1], tx, ty);
      const sy = lerp(dyg[i00], dyg[i00 + 1], dyg[i00 + cols], dyg[i00 + cols + 1], tx, ty);
      sample(src, w, h, x - sx, y - sy, out, (y * w + x) * 4);
    }
  }
  return out;
}

function applyPaint(base: Uint8ClampedArray, blurred: Uint8ClampedArray, w: number, h: number, controls: Control[]) {
  const smooths = controls.filter((control): control is Extract<Control, { op: "smooth" }> => control.op === "smooth");
  const lifts = controls.filter((control): control is Extract<Control, { op: "lighten" }> => control.op === "lighten");
  const out = new Uint8ClampedArray(base);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let smooth = 0;
      let lift = 0;
      for (const control of smooths) {
        const dx = (x - control.x) / control.rx;
        const dy = (y - control.y) / control.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) smooth = Math.max(smooth, control.strength * (1 - d2) * (1 - d2));
      }
      for (const control of lifts) {
        const dx = (x - control.x) / control.rx;
        const dy = (y - control.y) / control.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) lift = Math.max(lift, control.amount * (1 - d2) * (1 - d2));
      }
      if (smooth <= 0 && lift <= 0) continue;
      const index = (y * w + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        let value = base[index + channel];
        if (smooth > 0) value = value * (1 - smooth) + blurred[index + channel] * smooth;
        if (lift > 0) value = value + (255 - value) * lift;
        out[index + channel] = value;
      }
    }
  }
  return out;
}

function boxBlur(src: Uint8ClampedArray, w: number, h: number, radius: number) {
  return blurAxis(blurAxis(src, w, h, radius, true), w, h, radius, false);
}

function blurAxis(src: Uint8ClampedArray, w: number, h: number, radius: number, horizontal: boolean) {
  const out = new Uint8ClampedArray(src.length);
  const max = horizontal ? w : h;
  const lines = horizontal ? h : w;
  for (let line = 0; line < lines; line++) {
    for (let i = 0; i < max; i++) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      const start = Math.max(0, i - radius);
      const end = Math.min(max - 1, i + radius);
      for (let j = start; j <= end; j++) {
        const x = horizontal ? j : line;
        const y = horizontal ? line : j;
        const index = (y * w + x) * 4;
        red += src[index];
        green += src[index + 1];
        blue += src[index + 2];
        count++;
      }
      const x = horizontal ? i : line;
      const y = horizontal ? line : i;
      const index = (y * w + x) * 4;
      out[index] = red / count;
      out[index + 1] = green / count;
      out[index + 2] = blue / count;
      out[index + 3] = 255;
    }
  }
  return out;
}

function sample(src: Uint8ClampedArray, w: number, h: number, x: number, y: number, out: Uint8ClampedArray, oi: number) {
  const xx = Math.max(0, Math.min(w - 1.001, x));
  const yy = Math.max(0, Math.min(h - 1.001, y));
  const x0 = Math.floor(xx);
  const y0 = Math.floor(yy);
  const tx = xx - x0;
  const ty = yy - y0;
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  for (let c = 0; c < 3; c++) {
    const a = src[i00 + c] * (1 - tx) + src[i10 + c] * tx;
    const b = src[i01 + c] * (1 - tx) + src[i11 + c] * tx;
    out[oi + c] = a * (1 - ty) + b * ty;
  }
  out[oi + 3] = 255;
}

function gauss(dx: number, dy: number, radius: number) {
  const r = Math.max(2, radius);
  return Math.exp(-(dx * dx + dy * dy) / (2 * r * r));
}

function lerp(a: number, b: number, c: number, d: number, tx: number, ty: number) {
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function handledWarps(): WarpKind[] {
  return [
    "smooth-forehead",
    "smooth-glabella",
    "smooth-crows",
    "trough",
    "fold",
    "cheek",
    "temple",
    "nose-radix",
    "nose-dorsum",
    "nose-tip",
    "lips",
    "chin",
    "jaw",
    "masseter",
  ];
}
