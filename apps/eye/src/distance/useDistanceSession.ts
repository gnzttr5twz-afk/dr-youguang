import { useCallback, useEffect, useRef, useState } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import {
  ASSUMED_EYE_WIDTH_MM,
  ASSUMED_IRIS_MM,
  DETECT_WIDTH,
  median,
  roughDistanceMm,
} from '../optics';
import { loadStore } from '../storage';
import type { CameraProfile } from '../types';
import { featuresFromLandmarks } from './features';

export type CamStatus = 'idle' | 'starting' | 'ready' | 'need-face' | 'error';

export interface LiveFeature {
  featurePx: number | null;
  feature: 'iris' | 'eye-width' | null;
  facing: boolean;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/dr-youguang/eye/';
  const root = base.endsWith('/') ? base : `${base}/`;
  return new URL(path, `${window.location.origin}${root}`).toString();
}

async function getLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const wasm = await vision.FilesetResolver.forVisionTasks(asset('mediapipe/'));
      return vision.FaceLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: asset('models/face_landmarker.task'),
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

function cameraErrorMessage(err: unknown): string {
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '沒有鏡頭權限。iPhone 請到「設定 → Safari → 相機」允許，或改用捲尺。';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return '找不到前置鏡頭，請改用捲尺。';
  }
  if (err instanceof Error && err.message) return err.message;
  return '鏡頭無法啟動，請改用捲尺。';
}

export function useDistanceSession() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const runningRef = useRef(false);
  const roughRef = useRef(false);
  const profileRef = useRef<CameraProfile | null>(loadStore().camera);
  const bufferRef = useRef<number[]>([]);
  const liveRef = useRef<LiveFeature>({ featurePx: null, feature: null, facing: false });
  const statusRef = useRef<CamStatus>('idle');
  const [status, setStatus] = useState<CamStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [stableMm, setStableMm] = useState<number | null>(null);
  const [distanceKind, setDistanceKind] = useState<'calibrated' | 'rough' | null>(null);
  const [needsGesture, setNeedsGesture] = useState(false);

  const refreshProfile = useCallback(() => {
    profileRef.current = loadStore().camera;
    bufferRef.current = [];
  }, []);

  const setRough = useCallback((rough: boolean) => {
    roughRef.current = rough;
    bufferRef.current = [];
  }, []);

  const setStatusSafe = useCallback((next: CamStatus) => {
    if (statusRef.current === next) return;
    statusRef.current = next;
    setStatus(next);
  }, []);

  const stop = useCallback(() => {
    runningRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    bufferRef.current = [];
    setStableMm(null);
    setDistanceKind(null);
    setStatusSafe('idle');
  }, [setStatusSafe]);

  const resumePlayback = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    await video.play();
    setNeedsGesture(false);
    runningRef.current = true;
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setNeedsGesture(false);
    setStatusSafe('starting');
    try {
      if (!window.isSecureContext) {
        throw new Error('鏡頭需要 HTTPS。請改用捲尺。');
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('這個瀏覽器沒有鏡頭功能，請改用捲尺。');
      }
      const landmarker = await getLandmarker();
      landmarkerRef.current = landmarker;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error('畫面還沒準備好，請再按一次。');
      }
      video.srcObject = stream;
      video.muted = true;
      video.setAttribute('playsinline', 'true');
      video.playsInline = true;
      try {
        await video.play();
        setNeedsGesture(false);
      } catch {
        setNeedsGesture(true);
      }
      runningRef.current = true;
      setStatusSafe('need-face');
    } catch (err) {
      runningRef.current = false;
      setStatusSafe('error');
      setError(cameraErrorMessage(err));
    }
  }, []);

  const readStableMm = useCallback(() => {
    const xs = bufferRef.current;
    if (!xs.length) return null;
    return median(xs);
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let lastStamp = 0;
    let shownMm = -1;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!runningRef.current || !ctx) return;
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker || video.readyState < 2 || !video.videoWidth) return;
      if (now - last < 70) return;
      last = now;
      const scale = DETECT_WIDTH / video.videoWidth;
      canvas.width = DETECT_WIDTH;
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      let stamp = performance.now();
      if (stamp <= lastStamp) stamp = lastStamp + 1;
      lastStamp = stamp;
      let landmarks: { x: number; y: number }[] | undefined;
      try {
        landmarks = landmarker.detectForVideo(canvas, stamp).faceLandmarks?.[0];
      } catch {
        return;
      }
      if (!landmarks) {
        bufferRef.current = [];
        liveRef.current = { featurePx: null, feature: null, facing: false };
        if (shownMm !== -2) {
          shownMm = -2;
          setStableMm(null);
          setDistanceKind(null);
          setStatusSafe('need-face');
        }
        return;
      }
      const feat = featuresFromLandmarks(landmarks, canvas.width, canvas.height);
      const feature = feat.irisPx ? 'iris' : feat.eyeWidthPx ? 'eye-width' : null;
      const featurePx = feature === 'iris' ? feat.irisPx : feature === 'eye-width' ? feat.eyeWidthPx : null;
      liveRef.current = { featurePx, feature, facing: feat.facing };
      if (!featurePx || !feature) {
        bufferRef.current = [];
        setStatusSafe('need-face');
        return;
      }
      const profile = profileRef.current;
      let mm: number | null = null;
      let kind: 'calibrated' | 'rough' = 'rough';
      const profileMatches =
        profile &&
        profile.feature === feature &&
        Math.abs(profile.detectWidth - DETECT_WIDTH) < 2 &&
        profile.k > 0;
      if (!roughRef.current && profileMatches && profile) {
        mm = profile.k / featurePx;
        kind = 'calibrated';
      } else {
        const real = feature === 'iris' ? ASSUMED_IRIS_MM : ASSUMED_EYE_WIDTH_MM;
        mm = roughDistanceMm(featurePx, DETECT_WIDTH, real);
        kind = 'rough';
      }
      if (mm && mm >= 70 && mm <= 2500) {
        bufferRef.current = [...bufferRef.current, mm].slice(-10);
        const stable = median(bufferRef.current);
        if (shownMm < 0 || Math.abs(shownMm - stable) >= 1.5) {
          shownMm = stable;
          setStableMm(stable);
          setDistanceKind(kind);
        }
        setStatusSafe('ready');
      } else {
        bufferRef.current = [];
        setStableMm(null);
        setDistanceKind(kind);
        setStatusSafe('ready');
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => () => stop(), [stop]);

  return {
    videoRef,
    start,
    stop,
    status,
    error,
    stableMm,
    distanceKind,
    readStableMm,
    liveRef,
    setRough,
    refreshProfile,
    needsGesture,
    resumePlayback,
  };
}

export type DistanceSession = ReturnType<typeof useDistanceSession>;
