import type { CameraProfile, HistoryItem, Store } from './types';

const KEY = 'dr-youguang-v1';

const empty = (): Store => ({
  theme: 'auto',
  pxPerMm: null,
  camera: null,
  history: [],
});

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Store>;
    return {
      theme: parsed.theme ?? 'auto',
      pxPerMm: typeof parsed.pxPerMm === 'number' ? parsed.pxPerMm : null,
      camera: parsed.camera ?? null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return empty();
  }
}

export function saveStore(store: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* private mode or quota — the session can still finish on screen */
  }
}

export function updateStore(patch: Partial<Store>): Store {
  const next = { ...loadStore(), ...patch };
  saveStore(next);
  return next;
}

export function upsertHistory(item: HistoryItem): void {
  const store = loadStore();
  const history = [item, ...store.history.filter((h) => h.id !== item.id)].slice(0, 40);
  saveStore({ ...store, history });
}

export function deleteHistory(id: string): void {
  const store = loadStore();
  saveStore({ ...store, history: store.history.filter((h) => h.id !== id) });
}

export function setCalibration(pxPerMm: number): void {
  updateStore({ pxPerMm });
}

export function setCameraProfile(camera: CameraProfile | null): void {
  updateStore({ camera });
}

const DRAFT_KEY = 'dr-youguang-draft-v1';

export function loadDraft<T>(): T | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveDraft(value: unknown): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
