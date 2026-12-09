/**
 * Chinese voice picking for speechSynthesis.
 *
 * iPhone Safari usually exposes only compact system voices, not every
 * downloaded enhanced voice. Common names:
 *   Meijia  zh-TW  female
 *   Tingting zh-CN female
 *   Yu-shu  zh-CN  female (Siri) — not male
 *   Li-mu   zh-CN  male (Siri)
 *   Sinji   zh-HK  female
 * There is typically no Traditional Chinese male voice in this list.
 */

const FEMALE_NAMES = [
  "meijia",
  "meijia",
  "tingting",
  "sinji",
  "yushu",
  "lili",
  "yating",
  "yaling",
  "xiaoxiao",
  "xiaoyi",
  "xiaomo",
  "xiaorui",
  "xiaoshuang",
  "xiaoxuan",
  "xiaohan",
  "xiaomeng",
  "xiaoqiu",
  "xiaoyan",
  "xiaozhen",
  "huihui",
  "yaoyao",
  "hanhan",
  "hsiaochen",
  "hsiaoyu",
  "panpan",
  "shanshan",
];

const MALE_NAMES = [
  "limu",
  "kangkang",
  "yunyang",
  "yunxi",
  "yunjian",
  "yunhao",
  "yunye",
  "yunze",
  "yunfeng",
  "zhiwei",
];

export const NOTE_NO_MALE = "此裝置暫無男聲，已改用預設語音";
export const NOTE_NO_FEMALE = "此裝置暫無女聲，已改用預設語音";
export const NOTE_NO_ZH = "此裝置暫無中文語音，已改用預設語音";
export const NOTE_MISSING = "先前選擇的語音不在此裝置上，已改用預設語音";

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\s_\-]+/g, "");
}

export function voiceKey(voice) {
  if (!voice) return "";
  return voice.voiceURI || `${voice.name}|${voice.lang}`;
}

export function isChineseVoice(voice) {
  const lang = String(voice?.lang || "")
    .toLowerCase()
    .replace(/_/g, "-");
  if (lang === "zh" || lang.startsWith("zh-")) return true;
  const name = `${voice?.name || ""} ${voice?.voiceURI || ""}`;
  return /chinese|中文|國語|国语|普通话|粵語|粤语/.test(name);
}

export function inferGender(voice) {
  const blob = norm(`${voice?.name || ""} ${voice?.voiceURI || ""}`);
  for (const name of MALE_NAMES) {
    if (blob.includes(name)) return "male";
  }
  for (const name of FEMALE_NAMES) {
    if (blob.includes(name)) return "female";
  }
  const raw = `${voice?.name || ""} ${voice?.voiceURI || ""}`;
  if (/female|woman|女聲|女声/.test(raw)) return "female";
  if (/(^|[^a-z])male|男聲|男声/.test(raw)) return "male";
  return "unknown";
}

function langScore(lang) {
  const value = String(lang || "")
    .toLowerCase()
    .replace(/_/g, "-");
  if (value.startsWith("zh-tw") || value.includes("hant")) return 40;
  if (value.startsWith("zh-cn") || value.startsWith("zh-hans") || value === "zh") return 28;
  if (value.startsWith("zh-hk") || value.startsWith("zh-yue")) return 12;
  if (value.startsWith("zh")) return 20;
  return 0;
}

function scoreVoice(voice, gender) {
  let score = langScore(voice.lang);
  if (inferGender(voice) === gender) score += 50;
  const blob = norm(`${voice.name} ${voice.voiceURI}`);
  if (gender === "female" && blob.includes("meijia")) score += 20;
  if (gender === "male" && blob.includes("limu")) score += 20;
  if (voice.default) score += 1;
  return score;
}

function best(list, gender) {
  return [...list].sort((a, b) => scoreVoice(b, gender) - scoreVoice(a, gender))[0] || null;
}

export function listChineseVoices(voices) {
  const seen = new Set();
  const list = [];
  for (const voice of voices || []) {
    if (!isChineseVoice(voice)) continue;
    const key = `${voiceKey(voice)}|${voice.lang}|${voice.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(voice);
  }
  return list.sort((a, b) => {
    const delta = langScore(b.lang) - langScore(a.lang);
    if (delta) return delta;
    return String(a.name).localeCompare(String(b.name), "zh-Hant");
  });
}

function matchesKey(voice, key) {
  if (!key) return false;
  return voice.voiceURI === key || voiceKey(voice) === key || `${voice.name}|${voice.lang}` === key;
}

export function pickVoice(voices, { gender = "female", voiceURI = "" } = {}) {
  const zh = listChineseVoices(voices);
  if (voiceURI) {
    const exact = (voices || []).find((voice) => matchesKey(voice, voiceURI) && isChineseVoice(voice));
    if (exact) return { voice: exact, note: "", explicit: true };
  }
  if (!zh.length) {
    return { voice: null, note: voiceURI ? NOTE_MISSING : NOTE_NO_ZH, explicit: false };
  }
  if (voiceURI) {
    const gendered = zh.filter((voice) => inferGender(voice) === gender);
    const voice = gendered.length ? best(gendered, gender) : best(zh, gender);
    return { voice, note: NOTE_MISSING, explicit: false };
  }
  const gendered = zh.filter((voice) => inferGender(voice) === gender);
  if (gendered.length) return { voice: best(gendered, gender), note: "", explicit: false };
  return {
    voice: best(zh, gender),
    note: gender === "male" ? NOTE_NO_MALE : NOTE_NO_FEMALE,
    explicit: false,
  };
}

/** Male device speech: a real male zh voice, or the zh-TW voice spoken lower. */
export function planMaleDevice(voices) {
  const zh = listChineseVoices(voices);
  const males = zh.filter((voice) => inferGender(voice) === "male");
  if (males.length) {
    const voice = best(males, "male");
    return { voice, lang: voice.lang || "zh-CN", pitch: 0.96, lowered: false };
  }
  const tw = zh.filter((voice) => {
    const lang = String(voice.lang || "").toLowerCase().replace(/_/g, "-");
    return lang.startsWith("zh-tw") || lang.includes("hant");
  });
  const voice = (tw.length ? best(tw, "female") : best(zh, "female")) || null;
  return { voice, lang: voice?.lang || "zh-TW", pitch: 0.7, lowered: true };
}

export function voiceLabel(voice) {
  const gender = inferGender(voice);
  const genderText = gender === "female" ? "女聲" : gender === "male" ? "男聲" : "未標性別";
  return `${voice.name}・${genderText}・${voice.lang || "zh"}`;
}

/** Upper bound for the iOS fallback timer. onend usually finishes sooner. */
export function estimateSpeechMs(text, rate) {
  const chars = Array.from(text || "").length;
  const cps = 2.6 * Math.max(0.55, Number(rate) || 0.7);
  return Math.round(Math.min(20000, Math.max(2800, (chars / cps) * 1000 + 1200)));
}
