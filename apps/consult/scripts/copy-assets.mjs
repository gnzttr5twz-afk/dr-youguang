import { cpSync, createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const root = path.resolve(import.meta.dirname, "..");
const wasmSrc = path.join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmDest = path.join(root, "public/mediapipe/wasm");
mkdirSync(wasmDest, { recursive: true });
if (!existsSync(wasmSrc)) {
  console.warn("MediaPipe wasm not found. Run npm install.");
} else {
  cpSync(wasmSrc, wasmDest, { recursive: true });
  console.log("copied face landmarker wasm");
}

const fontDir = path.join(root, "public/fonts");
mkdirSync(fontDir, { recursive: true });
const fontSrc = path.join(root, "node_modules/@fontsource/noto-sans-tc/files");
for (const [file, dest] of [
  ["noto-sans-tc-chinese-traditional-400-normal.woff2", "NotoSansTC-400.woff2"],
  ["noto-sans-tc-chinese-traditional-700-normal.woff2", "NotoSansTC-700.woff2"],
]) {
  const from = path.join(fontSrc, file);
  const to = path.join(fontDir, dest);
  if (existsSync(from)) cpSync(from, to);
}

const modelDest = path.join(root, "public/mediapipe/face_landmarker.task");
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
if (!existsSync(modelDest) || statSync(modelDest).size < 1_000_000) {
  console.log("downloading face landmarker model…");
  const res = await fetch(modelUrl);
  if (!res.ok || !res.body) throw new Error(`model download failed: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(modelDest));
  console.log("saved", modelDest, statSync(modelDest).size);
} else {
  console.log("face landmarker model present");
}
