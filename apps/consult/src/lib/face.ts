import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { Landmark } from "../types";

let pending: Promise<FaceLandmarker> | null = null;
let chain: Promise<unknown> = Promise.resolve();

export function resetFaceModel() {
  pending = null;
}

export function preloadFaceModel() {
  return getLandmarker();
}

export function detectFace(image: HTMLImageElement): Promise<Landmark[] | null> {
  const job = chain.then(() => detectNow(image));
  chain = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

async function detectNow(image: HTMLImageElement) {
  const marker = await getLandmarker();
  const result = marker.detect(image);
  const face = result.faceLandmarks?.[0];
  if (!face?.length) return null;
  return face.map((point) => ({ x: point.x, y: point.y, z: point.z }));
}

function getLandmarker() {
  if (!pending) pending = createLandmarker();
  return pending;
}

function publicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || "/dr-youguang/consult/";
  return `${base}${path.replace(/^\//, "")}`;
}

async function createLandmarker() {
  const attempts: Array<[string, string]> = [
    [publicAsset("mediapipe/wasm"), publicAsset("mediapipe/face_landmarker.task")],
    [
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm",
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    ],
  ];
  const errors: string[] = [];
  for (const [wasm, model] of attempts) {
    try {
      const fileset = await FilesetResolver.forVisionTasks(wasm);
      return await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: model, delegate: "CPU" },
        runningMode: "IMAGE",
        numFaces: 1,
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  pending = null;
  throw new Error(errors.join(" | ") || "無法載入面部特徵模型");
}
