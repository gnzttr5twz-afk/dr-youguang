import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { MESH_PATHS } from "../lib/mesh";
import type { InjectionPoint, Landmark, ManualProfile, Pt } from "../types";

export function PhotoStage({
  image,
  points,
  selectedId,
  landmarks,
  showMesh,
  showIndex,
  manual,
  eline,
  placeHint,
  onSelect,
  onMove,
  onBackground,
  onManualMove,
}: {
  image: HTMLImageElement;
  points: InjectionPoint[];
  selectedId: string | null;
  landmarks: Landmark[] | null;
  showMesh: boolean;
  showIndex: boolean;
  manual?: ManualProfile;
  eline?: { nose: Pt; chin: Pt } | null;
  placeHint?: string;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onBackground: (x: number, y: number) => void;
  onManualMove?: (key: keyof ManualProfile, point: Pt) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ x: 0, y: 0, w: 1, h: 1 });
  const drag = useRef<{ kind: "point" | "manual"; id: string } | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      const width = frame.clientWidth;
      const height = frame.clientHeight;
      const scale = Math.min(width / image.width, height / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      setBox({ x: (width - w) / 2, y: (height - h) / 2, w, h });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [image]);

  function norm(clientX: number, clientY: number) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || box.w < 2 || box.h < 2) return { x: 0.5, y: 0.5 };
    return {
      x: clamp((clientX - rect.left - box.x) / box.w),
      y: clamp((clientY - rect.top - box.y) / box.h),
    };
  }

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!drag.current) return;
      const point = norm(event.clientX, event.clientY);
      if (drag.current.kind === "point") onMove(drag.current.id, point.x, point.y);
      else onManualMove?.(drag.current.id as keyof ManualProfile, point);
    };
    const up = () => {
      drag.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  });

  function pointerDown(event: ReactPointerEvent) {
    if ((event.target as HTMLElement).closest("[data-handle]")) return;
    onSelect(null);
    const point = norm(event.clientX, event.clientY);
    onBackground(point.x, point.y);
  }

  const labelIds = new Set<string>();
  for (const point of points) {
    const key = `${point.ruleId}:${point.side}`;
    if (!labelIds.has(key)) labelIds.add(point.id);
  }

  return (
    <div
      ref={frameRef}
      className="stage"
      onPointerDown={pointerDown}
    >
      <img src={image.src} alt="" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} draggable={false} />
      <svg className="mesh" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} viewBox={`0 0 ${box.w} ${box.h}`}>
        {showMesh && landmarks
          ? MESH_PATHS.map((path, index) => (
              <polyline
                key={index}
                fill="none"
                stroke="rgba(255,255,255,.75)"
                strokeWidth="1.2"
                points={path
                  .filter((item) => landmarks[item])
                  .map((item) => `${landmarks[item].x * box.w},${landmarks[item].y * box.h}`)
                  .join(" ")}
              />
            ))
          : null}
        {eline ? (
          <line
            x1={eline.nose.x * box.w}
            y1={eline.nose.y * box.h}
            x2={eline.chin.x * box.w}
            y2={eline.chin.y * box.h}
            stroke="#c4554a"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
        ) : null}
        {showIndex && landmarks
          ? landmarks.map((landmark, index) =>
              index % 15 === 0 ? (
                <text key={index} x={landmark.x * box.w} y={landmark.y * box.h} fill="#fff" fontSize="9">
                  {index}
                </text>
              ) : null,
            )
          : null}
      </svg>
      {points.map((point) => (
        <button
          key={point.id}
          type="button"
          data-handle="point"
          className={`marker ${point.product} ${point.ruleId.startsWith("nose") ? "nose" : ""} ${selectedId === point.id ? "selected" : ""}`}
          style={{ left: box.x + point.x * box.w, top: box.y + point.y * box.h }}
          aria-label={`${point.area} ${point.dose}`}
          onPointerDown={(event) => {
            event.stopPropagation();
            drag.current = { kind: "point", id: point.id };
            onSelect(point.id);
          }}
        >
          <span />
          {labelIds.has(point.id) || selectedId === point.id ? <em>{point.area}</em> : null}
        </button>
      ))}
      {manual
        ? (Object.entries(manual) as Array<[keyof ManualProfile, Pt | undefined]>).map(([key, point]) =>
            point ? (
              <button
                key={key}
                type="button"
                data-handle="manual"
                className="manual-dot"
                data-key={key}
                data-x={point.x.toFixed(3)}
                data-y={point.y.toFixed(3)}
                style={{ left: box.x + point.x * box.w, top: box.y + point.y * box.h }}
                aria-label={manualLabel(key)}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  drag.current = { kind: "manual", id: key };
                }}
              >
                {manualLabel(key)}
              </button>
            ) : null,
          )
        : null}
      {placeHint ? <p className="place-hint">{placeHint}</p> : null}
    </div>
  );
}

function manualLabel(key: keyof ManualProfile) {
  if (key === "nose") return "鼻尖";
  if (key === "upper") return "上唇";
  if (key === "lower") return "下唇";
  return "下巴";
}

function clamp(n: number) {
  return Math.min(0.98, Math.max(0.02, n));
}
