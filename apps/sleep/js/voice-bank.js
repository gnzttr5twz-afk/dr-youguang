import { STAGES } from "./guide.js";

const raw = new Map();
const decoded = new Map();

export function clipKeys() {
  const keys = ["closing", "test"];
  STAGES.forEach((stage, stageIndex) => {
    stage.lines.forEach((_, lineIndex) => {
      keys.push(`s${stageIndex}-l${lineIndex}`);
    });
  });
  return keys;
}

export function prefetchVoices() {
  for (const gender of ["female", "male"]) {
    for (const key of clipKeys()) {
      const id = `${gender}/${key}`;
      if (raw.has(id)) continue;
      fetch(`./voice/${id}.mp3`)
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.arrayBuffer();
        })
        .then((buffer) => {
          if (!raw.has(id)) raw.set(id, buffer);
        })
        .catch(() => {
          if (!raw.has(id)) raw.set(id, null);
        });
    }
  }
}

export async function loadClip(ctx, gender, key) {
  const id = `${gender}/${key}`;
  if (decoded.has(id)) return decoded.get(id);
  let bytes = raw.get(id);
  if (!bytes) {
    const res = await fetch(`./voice/${id}.mp3`);
    if (!res.ok) throw new Error("missing voice");
    bytes = await res.arrayBuffer();
    raw.set(id, bytes);
  }
  const audio = await ctx.decodeAudioData(bytes.slice(0));
  decoded.set(id, audio);
  return audio;
}
