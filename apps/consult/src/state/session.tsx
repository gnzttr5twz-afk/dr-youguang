import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { allGroupsOn } from "../config/groups";
import { cloneRules, loadStoredRules, RULES_STORAGE_KEY, saveStoredRules } from "../config/injectionRules";
import { analyzeFrontPhoto } from "../lib/analyze";
import { analyzeProfile, assessSide, manualComplete, profileFromLandmarks, profileFromManual } from "../lib/clinical";
import { detectFace, preloadFaceModel, resetFaceModel } from "../lib/face";
import { loadImageFile, loadImageUrl } from "../lib/images";
import { buildManualSidePoints, buildPoints, refreshRuleMeta } from "../lib/plan";
import type { Analysis, GroupId, InjectionPoint, InjectionRule, Landmark, ManualProfile, PhotoView, Pt } from "../types";

export type Step = "consent" | "photos" | "plan" | "simulate" | "export";

export interface PhotoSlot {
  url: string;
  image: HTMLImageElement;
  width: number;
  height: number;
  landmarks: Landmark[] | null;
  landmarkStatus: "pending" | "ok" | "fail" | "unreliable";
  manual: ManualProfile;
  analysis: Analysis | null;
}

interface SimState {
  front: string | null;
  side: string | null;
}

interface State {
  step: Step;
  consent: boolean;
  front: PhotoSlot | null;
  side: PhotoSlot | null;
  points: InjectionPoint[];
  dismissed: string[];
  rules: InjectionRule[];
  groups: Record<GroupId, boolean>;
  physicianName: string;
  clientRef: string;
  intensity: number;
  sims: SimState;
  simKind: { front: "local" | "ai" | null; side: "local" | "ai" | null };
  modelStatus: "idle" | "loading" | "ready" | "error";
  modelError: string | null;
  photoError: string | null;
  selectedId: string | null;
  placeRuleId: string | null;
  sideMode: "auto" | "manual";
}

function emptyState(): State {
  return {
    step: "consent",
    consent: false,
    front: null,
    side: null,
    points: [],
    dismissed: [],
    rules: loadStoredRules(),
    groups: allGroupsOn(),
    physicianName: "",
    clientRef: "",
    intensity: 1,
    sims: { front: null, side: null },
    simKind: { front: null, side: null },
    modelStatus: "idle",
    modelError: null,
    photoError: null,
    selectedId: null,
    placeRuleId: null,
    sideMode: "auto",
  };
}

interface SessionApi {
  state: State;
  acceptConsent: () => void;
  clearSession: () => void;
  setStep: (step: Step) => void;
  setPhotoFromFile: (view: PhotoView, file: Blob) => Promise<void>;
  loadSamples: () => Promise<void>;
  setManualPoint: (key: keyof ManualProfile, point: Pt) => void;
  clearManual: () => void;
  setSideMode: (mode: "auto" | "manual") => void;
  toggleGroup: (id: GroupId) => void;
  updateRules: (rules: InjectionRule[]) => void;
  resetRules: () => void;
  movePoint: (id: string, x: number, y: number) => void;
  setDose: (id: string, dose: number) => void;
  setDepth: (id: string, depth: string) => void;
  deletePoint: (id: string) => void;
  addPoint: (ruleId: string, view: PhotoView, x: number, y: number) => void;
  restoreSuggestions: () => void;
  selectPoint: (id: string | null) => void;
  setPlaceRule: (id: string | null) => void;
  setPhysicianName: (value: string) => void;
  setClientRef: (value: string) => void;
  setIntensity: (value: number) => void;
  setSim: (view: PhotoView, url: string, kind: "local" | "ai") => void;
  retryModel: () => void;
}

const SessionContext = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(emptyState);
  const rulesRef = useRef(state.rules);
  rulesRef.current = state.rules;
  const [modelAttempt, setModelAttempt] = useState(0);

  useEffect(() => {
    if (!state.consent) return;
    let cancel = false;
    setState((current) => ({ ...current, modelStatus: "loading", modelError: null }));
    preloadFaceModel()
      .then(() => {
        if (!cancel) setState((current) => ({ ...current, modelStatus: "ready", modelError: null }));
      })
      .catch((error: unknown) => {
        if (!cancel) {
          setState((current) => ({
            ...current,
            modelStatus: "error",
            modelError: error instanceof Error ? error.message : "無法載入面部特徵模型",
          }));
        }
      });
    return () => {
      cancel = true;
    };
  }, [state.consent, modelAttempt]);

  useEffect(() => {
    const photo = state.front;
    if (!photo) return;
    const { url, image } = photo;
    let cancel = false;
    detectFace(image)
      .then((landmarks) => {
        if (cancel) return;
        if (!landmarks) {
          setState((current) => patchPhoto(current, "front", url, { landmarks: null, landmarkStatus: "fail", analysis: null }));
          return;
        }
        const analysis = analyzeFrontPhoto(landmarks, image);
        const generated = buildPoints(rulesRef.current, landmarks, "front");
        setState((current) => {
          if (current.front?.url !== url) return current;
          return {
            ...patchPhoto(current, "front", url, { landmarks, landmarkStatus: "ok", analysis }),
            points: replaceView(current.points, "front", generated),
          };
        });
      })
      .catch(() => {
        if (!cancel) setState((current) => patchPhoto(current, "front", url, { landmarks: null, landmarkStatus: "fail", analysis: null }));
      });
    return () => {
      cancel = true;
    };
  }, [state.front?.url]);

  useEffect(() => {
    const photo = state.side;
    if (!photo) return;
    const { url, image } = photo;
    let cancel = false;
    detectFace(image)
      .then((landmarks) => {
        if (cancel) return;
        const quality = landmarks ? assessSide(landmarks) : "fail";
        setState((current) => {
          if (current.side?.url !== url) return current;
          const status = quality === "ok" ? "ok" : quality === "unreliable" ? "unreliable" : "fail";
          const preferManual = quality !== "ok" || current.sideMode === "manual";
          if (!preferManual && landmarks) {
            return {
              ...patchPhoto(current, "side", url, {
                landmarks,
                landmarkStatus: "ok",
                analysis: analyzeProfile(profileFromLandmarks(landmarks)),
              }),
              sideMode: "auto",
              points: replaceView(current.points, "side", buildPoints(rulesRef.current, landmarks, "side")),
            };
          }
          const manual = current.side.manual;
          const done = manualComplete(manual);
          return {
            ...patchPhoto(current, "side", url, {
              landmarks,
              landmarkStatus: status,
              manual,
              analysis: done ? analyzeProfile(profileFromManual(manual)) : null,
            }),
            sideMode: "manual",
            points: replaceView(current.points, "side", done ? buildManualSidePoints(rulesRef.current, manual) : []),
          };
        });
      })
      .catch(() => {
        if (cancel) return;
        if (!cancel) {
          setState((current) => {
            if (current.side?.url !== url) return current;
            const manual = current.side.manual;
            const done = manualComplete(manual);
            return {
              ...patchPhoto(current, "side", url, {
                landmarks: null,
                landmarkStatus: "fail",
                analysis: done ? analyzeProfile(profileFromManual(manual)) : null,
                manual,
              }),
              sideMode: "manual",
              points: done ? replaceView(current.points, "side", buildManualSidePoints(rulesRef.current, manual)) : current.points,
            };
          });
        }
      });
    return () => {
      cancel = true;
    };
  }, [state.side?.url]);

  const api = useMemo<SessionApi>(() => {
    const ingest = (view: PhotoView, loaded: { url: string; image: HTMLImageElement; width: number; height: number }) => {
      setState((current) => {
        const previous = current[view];
        if (previous) URL.revokeObjectURL(previous.url);
        revokeSim(current.sims[view]);
        const slot: PhotoSlot = {
          url: loaded.url,
          image: loaded.image,
          width: loaded.width,
          height: loaded.height,
          landmarks: null,
          landmarkStatus: "pending",
          manual: {},
          analysis: null,
        };
        return {
          ...current,
          [view]: slot,
          points: current.points.filter((point) => point.view !== view),
          dismissed: current.dismissed.filter((id) => !id.startsWith(`${view}:`)),
          sims: { ...current.sims, [view]: null },
          simKind: { ...current.simKind, [view]: null },
          photoError: null,
          placeRuleId: null,
        };
      });
    };

    return {
      state,
      acceptConsent: () => setState((current) => ({ ...current, consent: true })),
      clearSession: () => {
        setState((current) => {
          revokePhoto(current.front);
          revokePhoto(current.side);
          revokeSim(current.sims.front);
          revokeSim(current.sims.side);
          return { ...emptyState(), rules: current.rules, modelStatus: current.modelStatus, modelError: current.modelError };
        });
      },
      setStep: (step) => setState((current) => ({ ...current, step })),
      setPhotoFromFile: async (view, file) => {
        try {
          ingest(view, await loadImageFile(file));
        } catch (error) {
          setState((current) => ({ ...current, photoError: error instanceof Error ? error.message : "無法讀取圖片，請改用 JPEG 或 PNG。" }));
        }
      },
      loadSamples: async () => {
        try {
          const base = import.meta.env.BASE_URL || "/dr-youguang/consult/";
          const [front, side] = await Promise.all([
            loadImageUrl(`${base}samples/front.jpg`),
            loadImageUrl(`${base}samples/side.jpg`),
          ]);
          ingest("front", front);
          ingest("side", side);
        } catch (error) {
          setState((current) => ({ ...current, photoError: error instanceof Error ? error.message : "無法載入示範照片" }));
        }
      },
      setManualPoint: (key, point) => {
        setState((current) => {
          if (!current.side) return current;
          const manual = { ...current.side.manual, [key]: point };
          const done = manualComplete(manual);
          const generated = done ? buildManualSidePoints(current.rules, manual) : [];
          return {
            ...current,
            sideMode: "manual",
            side: {
              ...current.side,
              manual,
              analysis: done ? analyzeProfile(profileFromManual(manual)) : current.side.analysis,
            },
            points: done ? upsertAuto(current.points, "side", generated, current.dismissed) : current.points.filter((item) => item.view !== "side" || !item.auto),
          };
        });
      },
      clearManual: () => {
        setState((current) => {
          if (!current.side) return current;
          return {
            ...current,
            side: { ...current.side, manual: {}, analysis: null },
            points: current.points.filter((point) => point.view !== "side"),
          };
        });
      },
      setSideMode: (mode) => {
        setState((current) => {
          if (!current.side) return { ...current, sideMode: mode };
          if (mode === "auto" && current.side.landmarks && current.side.landmarkStatus === "ok") {
            return {
              ...current,
              sideMode: "auto",
              side: { ...current.side, analysis: analyzeProfile(profileFromLandmarks(current.side.landmarks)) },
              points: replaceView(current.points, "side", buildPoints(current.rules, current.side.landmarks, "side")),
            };
          }
          const manual = current.side.manual;
          const done = manualComplete(manual);
          return {
            ...current,
            sideMode: "manual",
            side: { ...current.side, analysis: done ? analyzeProfile(profileFromManual(manual)) : null },
            points: replaceView(current.points, "side", done ? buildManualSidePoints(current.rules, manual) : []),
          };
        });
      },
      toggleGroup: (id) => setState((current) => ({ ...current, groups: { ...current.groups, [id]: !current.groups[id] } })),
      updateRules: (rules) => {
        const normalized = rules.map(normalizeRule);
        saveStoredRules(normalized);
        setState((current) => ({ ...current, rules: normalized, points: refreshRuleMeta(current.points, normalized) }));
      },
      resetRules: () => {
        localStorage.removeItem(RULES_STORAGE_KEY);
        const rules = cloneRules();
        setState((current) => ({ ...current, rules, points: refreshRuleMeta(current.points, rules) }));
      },
      movePoint: (id, x, y) => {
        setState((current) => ({
          ...current,
          points: current.points.map((point) => (point.id === id ? { ...point, x, y, moved: true } : point)),
        }));
      },
      setDose: (id, dose) => {
        if (!Number.isFinite(dose) || dose < 0) return;
        setState((current) => ({
          ...current,
          points: current.points.map((point) => (point.id === id ? { ...point, dose, doseTouched: true } : point)),
        }));
      },
      setDepth: (id, depth) => {
        setState((current) => ({
          ...current,
          points: current.points.map((point) => (point.id === id ? { ...point, depth, depthTouched: true } : point)),
        }));
      },
      deletePoint: (id) => {
        setState((current) => ({
          ...current,
          selectedId: current.selectedId === id ? null : current.selectedId,
          dismissed: current.dismissed.includes(id) ? current.dismissed : [...current.dismissed, id],
          points: current.points.filter((point) => point.id !== id),
        }));
      },
      addPoint: (ruleId, view, x, y) => {
        setState((current) => {
          const rule = current.rules.find((item) => item.id === ruleId);
          if (!rule) return current;
          const side = rule.scope === "per-side" ? (x < 0.5 ? "left" : "right") : "mid";
          const siblings = rule.anchors.filter((anchor) => rule.scope === "total" || anchor.side === side).length || 1;
          const dose = roundDose(rule.defaultDose / siblings, rule.unit);
          const point: InjectionPoint = {
            id: `${view}:${rule.id}:extra:${crypto.randomUUID()}`,
            ruleId: rule.id,
            group: rule.group,
            view,
            area: rule.area,
            product: rule.product,
            unit: rule.unit,
            scope: rule.scope,
            side,
            x,
            y,
            dose,
            weight: 1,
            areaMin: rule.doseMin,
            areaMax: rule.doseMax,
            areaDefault: rule.defaultDose,
            depth: rule.depth,
            caution: rule.caution,
            warp: rule.warp,
            simNote: rule.simNote,
            auto: false,
            moved: true,
            doseTouched: true,
            depthTouched: false,
          };
          return { ...current, points: [...current.points, point], selectedId: point.id, placeRuleId: null };
        });
      },
      restoreSuggestions: () => {
        setState((current) => {
          const front = current.front?.landmarks ? buildPoints(current.rules, current.front.landmarks, "front") : [];
          let side: InjectionPoint[] = [];
          if (current.side?.landmarks && current.side.landmarkStatus === "ok" && current.sideMode === "auto") {
            side = buildPoints(current.rules, current.side.landmarks, "side");
          } else if (current.side && manualComplete(current.side.manual)) {
            side = buildManualSidePoints(current.rules, current.side.manual);
          }
          return { ...current, dismissed: [], points: [...front, ...side], selectedId: null };
        });
      },
      selectPoint: (id) => setState((current) => ({ ...current, selectedId: id })),
      setPlaceRule: (id) => setState((current) => ({ ...current, placeRuleId: id })),
      setPhysicianName: (physicianName) => setState((current) => ({ ...current, physicianName })),
      setClientRef: (clientRef) => setState((current) => ({ ...current, clientRef })),
      setIntensity: (intensity) => setState((current) => ({ ...current, intensity })),
      setSim: (view, url, kind) => {
        setState((current) => {
          revokeSim(current.sims[view]);
          return {
            ...current,
            sims: { ...current.sims, [view]: url },
            simKind: { ...current.simKind, [view]: kind },
          };
        });
      },
      retryModel: () => {
        resetFaceModel();
        setModelAttempt((attempt) => attempt + 1);
      },
    };
  }, [state]);

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("missing session");
  return value;
}

function patchPhoto(state: State, view: PhotoView, url: string, patch: Partial<PhotoSlot>): State {
  const photo = state[view];
  if (!photo || photo.url !== url) return state;
  return { ...state, [view]: { ...photo, ...patch } };
}

function replaceView(points: InjectionPoint[], view: PhotoView, generated: InjectionPoint[]) {
  return [...points.filter((point) => point.view !== view), ...generated];
}

function upsertAuto(points: InjectionPoint[], view: PhotoView, generated: InjectionPoint[], dismissed: string[]) {
  const previous = new Map(points.filter((point) => point.view === view && point.auto).map((point) => [point.id, point]));
  const manual = points.filter((point) => point.view !== view || !point.auto);
  const next = generated
    .filter((point) => !dismissed.includes(point.id))
    .map((point) => {
      const old = previous.get(point.id);
      if (!old) return point;
      return {
        ...point,
        x: old.moved ? old.x : point.x,
        y: old.moved ? old.y : point.y,
        dose: old.doseTouched ? old.dose : point.dose,
        depth: old.depthTouched ? old.depth : point.depth,
        moved: old.moved,
        doseTouched: old.doseTouched,
        depthTouched: old.depthTouched,
      };
    });
  return [...manual, ...next];
}

function normalizeRule(rule: InjectionRule): InjectionRule {
  let doseMin = rule.doseMin;
  let doseMax = rule.doseMax;
  let defaultDose = rule.defaultDose;
  if (doseMin > doseMax) [doseMin, doseMax] = [doseMax, doseMin];
  defaultDose = Math.min(doseMax, Math.max(doseMin, defaultDose));
  return { ...rule, doseMin, doseMax, defaultDose };
}

function roundDose(dose: number, unit: InjectionRule["unit"]) {
  if (unit === "U") return Math.max(1, Math.round(dose));
  if (unit === "vial") return Math.round(dose * 10) / 10;
  return Math.round(dose * 100) / 100;
}

function revokePhoto(photo: PhotoSlot | null) {
  if (photo) URL.revokeObjectURL(photo.url);
}

function revokeSim(url: string | null) {
  if (url) URL.revokeObjectURL(url);
}
