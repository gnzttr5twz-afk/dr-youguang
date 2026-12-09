const KEY = 'dr-youguang-speak';

/** Voice is on unless the person has explicitly turned it off. */
export function loadSpeak(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveSpeak(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

/** Everyday Taiwanese reading: 200 → 二百, 125 → 一百二十五, 45 → 四十五. */
export function zhInt(value: number): string {
  const n = Math.round(Math.abs(value));
  if (!Number.isFinite(n)) return '';
  if (n < 10) return DIGITS[n];
  if (n < 20) return `十${n % 10 ? DIGITS[n % 10] : ''}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${DIGITS[tens]}十${ones ? DIGITS[ones] : ''}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    const head = `${DIGITS[hundreds]}百`;
    if (rest === 0) return head;
    if (rest < 10) return `${head}零${DIGITS[rest]}`;
    return head + zhInt(rest);
  }
  return String(n);
}

/** How long to wait before the next line. Does not use the speech 'end' event. */
export function guidanceMs(text: string): number {
  const chars = [...text].length;
  return Math.min(18000, Math.max(800, chars * 320 + 600));
}

type Synth = SpeechSynthesis;
type Utter = SpeechSynthesisUtterance;

let enabled = true;
let lastLine = '';
let primedLine = '';
let primedUntil = 0;
let generation = 0;
let guideTimer = 0;
let keepAliveTimer = 0;
let audioCtx: AudioContext | null = null;

function synth(): Synth | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  return window.speechSynthesis;
}

function pickVoice(engine: Synth): SpeechSynthesisVoice | undefined {
  const voices = engine.getVoices();
  return (
    voices.find((item) => item.lang.toLowerCase().replace('_', '-').startsWith('zh-tw')) ||
    voices.find((item) => item.lang.toLowerCase().startsWith('zh'))
  );
}

function makeUtterance(engine: Synth, text: string): Utter {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-TW';
  utterance.rate = 0.8;
  utterance.pitch = 1;
  const voice = pickVoice(engine);
  if (voice) utterance.voice = voice;
  return utterance;
}

function clearGuideTimer(): void {
  if (guideTimer) window.clearTimeout(guideTimer);
  guideTimer = 0;
}

function stopKeepAlive(): void {
  if (keepAliveTimer) window.clearInterval(keepAliveTimer);
  keepAliveTimer = 0;
}

/** iOS Safari stops long speech unless it is paused and resumed on a timer. */
function startKeepAlive(engine: Synth): void {
  if (keepAliveTimer) return;
  keepAliveTimer = window.setInterval(() => {
    try {
      if (!engine.speaking) return;
      engine.pause();
      engine.resume();
    } catch {
      /* ignore */
    }
  }, 8000);
}

function armGuidance(gen: number, text: string): void {
  clearGuideTimer();
  guideTimer = window.setTimeout(() => {
    if (gen !== generation) return;
    stopKeepAlive();
  }, guidanceMs(text));
}

function speakNow(text: string, fromGesture: boolean): void {
  const engine = synth();
  lastLine = text;
  generation += 1;
  const gen = generation;
  if (!engine || !enabled || !text) {
    armGuidance(gen, text || ' ');
    return;
  }
  const utterance = makeUtterance(engine, text);
  if (fromGesture) {
    try {
      engine.cancel();
      engine.speak(utterance);
    } catch {
      /* ignore */
    }
    startKeepAlive(engine);
    armGuidance(gen, text);
    return;
  }
  try {
    engine.cancel();
  } catch {
    /* ignore */
  }
  window.setTimeout(() => {
    if (gen !== generation) return;
    try {
      engine.speak(utterance);
      startKeepAlive(engine);
    } catch {
      /* ignore */
    }
  }, 60);
  armGuidance(gen, text);
}

/** First tap. Must run inside the click handler so iOS allows later speech. */
export function unlockGuidance(firstLine: string): void {
  enabled = true;
  primedLine = firstLine;
  primedUntil = Date.now() + 2500;
  unlockAudio();
  speakNow(firstLine, true);
}

export function setGuidanceEnabled(on: boolean): void {
  enabled = on;
  if (!on) guideStop();
}

export function guideSay(text: string): void {
  if (!text) return;
  if (text === primedLine && Date.now() < primedUntil) return;
  primedLine = '';
  speakNow(text, false);
}

export function guideSayIfIdle(text: string): void {
  if (!enabled || !text || guideTimer) return;
  guideSay(text);
}

export function guideStop(): void {
  generation += 1;
  clearGuideTimer();
  stopKeepAlive();
  try {
    synth()?.cancel();
  } catch {
    /* ignore */
  }
}

export function replayCurrent(): void {
  if (lastLine) guideSay(lastLine);
}

export function currentLine(): string {
  return lastLine;
}

function unlockAudio(): void {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
}

function tone(freq: number, seconds: number, gain: number): void {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const now = audioCtx.currentTime;
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp);
  amp.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function confirmCue(): void {
  try {
    navigator.vibrate?.(40);
  } catch {
    /* ignore */
  }
  tone(880, 0.16, 0.07);
}

export function softTick(): void {
  tone(660, 0.05, 0.02);
}

import { cylinderText, degreeOf, eyeName, sphereHeadline } from './format';
import type { EyeId, EyeResult, RefractionRecord } from './types';

export function spokenEye(eye: EyeId, result?: EyeResult): string {
  const name = eyeName(eye);
  if (!result) return `${name}這次沒有測。`;
  if (!result.measurable) return `${name}這次看不出度數。`;
  const head = sphereHeadline(result);
  const cyl = cylinderText(result);
  let line = name;
  if (head.degree == null) line += '看不出度數。';
  else if (head.degree === 0) line += '沒有測到明顯近視。';
  else line += `${head.kicker}約${zhInt(head.degree)}度。`;
  if (cyl.degree > 0) line += `散光約${zhInt(cyl.degree)}度。`;
  if (result.add >= 0.5) line += `看近大約再加${zhInt(degreeOf(result.add))}度。`;
  return line;
}

export function spokenRecord(record: RefractionRecord): string {
  return `${spokenEye('OD', record.eyes.OD)}${spokenEye('OS', record.eyes.OS)}這是大約的度數，常常會差五十度左右，不能拿去配眼鏡。`;
}

export function spokenHour(hour: 1 | 2 | 3 | 4 | 5 | 6): string {
  switch (hour) {
    case 6:
      return '十二點到六點，直的那條';
    case 3:
      return '三點到九點，橫的那條';
    case 1:
      return '一點到七點那條';
    case 2:
      return '兩點到八點那條';
    case 4:
      return '四點到十點那條';
    case 5:
      return '五點到十一點那條';
  }
}
