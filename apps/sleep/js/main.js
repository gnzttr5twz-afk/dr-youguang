import { TRACK_COUNT, createSoundscape } from "./audio.js";
import {
  CLOSING,
  cycleLabel,
  eyeMode,
  hintFor,
  nextStageLabel,
  promptFor,
  sentenceLabel,
  stageLabel,
  STAGES,
  advance,
  idleSession,
  retreat,
  skipStage,
  startSession,
} from "./guide.js";
import {
  estimateSpeechMs,
  inferGender,
  listChineseVoices,
  NOTE_NO_ZH,
  pickVoice,
  planMaleDevice,
  voiceKey,
  voiceLabel,
} from "./voices.js";
import { loadClip, prefetchVoices } from "./voice-bank.js";

const KEY = "dr-youguang-v1";
const DEFAULTS = {
  cycles: 3,
  buffer: 10,
  voiceEnabled: true,
  voiceVolume: 0.72,
  voiceRate: 0.7,
  voiceGender: "female",
  voiceURI: "",
  musicTrack: 0,
  musicRotate: false,
  musicVolume: 0.48,
  musicMuted: false,
};

const soundscape = createSoundscape();
const hasSpeech = "speechSynthesis" in window;

const $ = (id) => document.getElementById(id);
const stageEl = $("stage-label");
const cycleEl = $("cycle-label");
const barsEl = $("bars");
const eyesEl = $("eyes");
const promptEl = $("prompt");
const hintEl = $("hint");
const nextEl = $("next-label");
const sentenceEl = $("sentence-label");
const engineEl = $("engine");
const startBtn = $("start");
const stopBtn = $("stop");
const prevBtn = $("prev");
const nextBtn = $("next");
const skipBtn = $("skip");
const bufferInput = $("buffer");
const bufferReadout = $("buffer-readout");
const voiceEnabled = $("voice-enabled");
const voiceSelect = $("voice-select");
const voiceNote = $("voice-note");
const testBtn = $("test-voice");
const voiceVolume = $("voice-volume");
const volReadout = $("vol-readout");
const voiceRate = $("voice-rate");
const rateReadout = $("rate-readout");
const musicVolume = $("music-volume");
const musicVolReadout = $("music-vol-readout");
const musicMute = $("music-mute");
const musicRotate = $("music-rotate");
const blackout = $("blackout");
const blackoutHint = $("blackout-hint");
const audioHint = $("audio-hint");
const deviceVoice = $("device-voice");
const TEST_LINE = "你好，我是助眠引導。請閉上眼睛，慢慢呼吸。";

let settings = load();
let session = idleSession();
let running = false;
let testing = false;
let gen = 0;
let gapLeft = 0;
let fadeLeft = 0;
let sleepCancel = null;
let speakCancel = null;
let wakeLock = null;
let voices = [];
let voicesReady = false;
let voiceListKey = "";
let blackTapAt = 0;
let deviceFallback = false;
let testToken = 0;
let sessionTimer = null;
let cueToken = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function sanitize(raw) {
  const cycles = [0, 2, 3, 5].includes(Number(raw.cycles)) ? Number(raw.cycles) : 3;
  const buffer = [0, 10, 20].includes(Number(raw.buffer)) ? Number(raw.buffer) : 10;
  return {
    cycles,
    buffer,
    voiceEnabled: raw.voiceEnabled !== false,
    voiceVolume: clamp(Number(raw.voiceVolume) || 0, 0, 1),
    voiceRate: clamp(Number(raw.voiceRate) || 0.7, 0.55, 1),
    voiceGender: raw.voiceGender === "male" ? "male" : "female",
    voiceURI: typeof raw.voiceURI === "string" ? raw.voiceURI : "",
    musicTrack: clamp(Math.round(Number.isFinite(Number(raw.musicTrack)) ? Number(raw.musicTrack) : 0), 0, TRACK_COUNT - 1),
    musicRotate: Boolean(raw.musicRotate),
    musicVolume: clamp(Number.isFinite(Number(raw.musicVolume)) ? Number(raw.musicVolume) : 0.48, 0, 1),
    musicMuted: Boolean(raw.musicMuted),
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return sanitize({ ...DEFAULTS, ...JSON.parse(raw) });
  } catch (err) {
    return { ...DEFAULTS };
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch (err) {
    /* private mode */
  }
}

function rateText(rate) {
  const label = rate.toFixed(2);
  if (rate < 0.75) return `${label}× 極慢`;
  if (rate < 0.9) return `${label}× 慢`;
  return `${label}× 自然`;
}

function bufferText(value) {
  if (value === 0) return "標準（0 秒）";
  if (value === 20) return "最長（+20 秒）";
  return "+10 秒（深緩停留）";
}

function applyControls() {
  bufferInput.value = String(settings.buffer);
  bufferReadout.textContent = bufferText(settings.buffer);
  voiceEnabled.checked = settings.voiceEnabled;
  voiceVolume.value = String(Math.round(settings.voiceVolume * 100));
  volReadout.textContent = `${Math.round(settings.voiceVolume * 100)}%`;
  voiceRate.value = String(Math.round(settings.voiceRate * 100));
  rateReadout.textContent = rateText(settings.voiceRate);
  musicVolume.value = String(Math.round(settings.musicVolume * 100));
  musicVolReadout.textContent = `${Math.round(settings.musicVolume * 100)}%`;
  musicRotate.checked = settings.musicRotate;
  musicMute.setAttribute("aria-pressed", settings.musicMuted ? "true" : "false");
  musicMute.textContent = settings.musicMuted ? "取消靜音" : "靜音";
  document.querySelectorAll("#cycles button").forEach((btn) => {
    btn.setAttribute("aria-pressed", Number(btn.dataset.cycles) === settings.cycles ? "true" : "false");
  });
  document.querySelectorAll("#gender button").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.gender === settings.voiceGender ? "true" : "false");
  });
  document.querySelectorAll("#tracks button").forEach((btn) => {
    btn.setAttribute("aria-checked", Number(btn.dataset.track) === settings.musicTrack ? "true" : "false");
  });
  soundscape.setVolume(settings.musicVolume, settings.musicMuted);
  soundscape.setVoiceVolume(settings.voiceVolume);
}

function voiceName() {
  return settings.voiceGender === "male" ? "男聲" : "女聲";
}

function engineText() {
  const pace = rateText(settings.voiceRate);
  if (session.phase === "fading") return `引擎狀態：漸弱淡出 ${fadeLeft || 15} 秒`;
  if (gapLeft > 0) return `引擎狀態：句間留白 ${gapLeft} 秒`;
  if (deviceFallback && !hasSpeech) return "引擎狀態：此瀏覽器不支援語音，改以文字與計時引導";
  if (running) {
    return deviceFallback
      ? `引擎狀態：正在引導・第 ${session.cycle} 輪（裝置語音 ${pace}）`
      : `引擎狀態：正在引導・第 ${session.cycle} 輪・真人${voiceName()}`;
  }
  if (testing) return "引擎狀態：正在試聽語音";
  if (deviceFallback) return `引擎狀態：已改用裝置語音（${pace}・句間留白）`;
  return `引擎狀態：真人語音就緒（${voiceName()}・句間留白）`;
}

function render() {
  stageEl.textContent = stageLabel(session);
  cycleEl.textContent = cycleLabel(session, settings.cycles);
  promptEl.textContent = promptFor(session);
  hintEl.textContent = hintFor(session);
  nextEl.textContent = nextStageLabel(session, settings.cycles);
  sentenceEl.textContent = sentenceLabel(session);
  engineEl.textContent = engineText();
  promptEl.setAttribute("aria-live", settings.voiceEnabled ? "off" : "polite");
  const mode = eyeMode(session);
  eyesEl.className = `eyes ${mode}`;
  [...barsEl.children].forEach((bar, index) => {
    const active = session.phase !== "idle" && session.stageIndex >= index;
    bar.classList.toggle("on", active);
    bar.classList.toggle("current", session.phase === "running" && session.stageIndex === index);
  });
  const guiding = running && session.phase === "running";
  startBtn.disabled = running;
  stopBtn.disabled = !running;
  prevBtn.disabled = !guiding;
  nextBtn.disabled = !guiding;
  skipBtn.disabled = !guiding;
  testBtn.disabled = running || testing;
  document.body.classList.toggle("fading", session.phase === "fading");
}

function chosenVoice() {
  return pickVoice(voices, {
    gender: settings.voiceGender,
    voiceURI: settings.voiceURI,
  });
}

function updateVoiceNote() {
  if (!deviceFallback) return;
  if (!hasSpeech) {
    voiceNote.hidden = false;
    voiceNote.className = "note warn";
    voiceNote.textContent = "此瀏覽器不支援語音合成，仍會用文字與計時引導。";
    return;
  }
  if (!voicesReady) {
    voiceNote.hidden = false;
    voiceNote.className = "note";
    voiceNote.textContent = "正在讀取此裝置的中文語音…";
    return;
  }
  const picked = chosenVoice();
  voiceNote.hidden = false;
  if (picked.note) {
    voiceNote.className = "note warn";
    voiceNote.textContent = picked.note;
    return;
  }
  if (picked.voice) {
    voiceNote.className = "note";
    voiceNote.textContent = `目前語音：${voiceLabel(picked.voice)}`;
    return;
  }
  voiceNote.className = "note warn";
  voiceNote.textContent = NOTE_NO_ZH;
}

function fillVoices() {
  const list = listChineseVoices(voices);
  const key = list.map((voice) => voiceKey(voice)).join("|");
  if (key === voiceListKey && voiceSelect.options.length) {
    updateVoiceNote();
    return;
  }
  voiceListKey = key;
  const prev = settings.voiceURI;
  voiceSelect.replaceChildren();
  voiceSelect.add(new Option("自動（依所選聲線）", ""));
  for (const voice of list) {
    voiceSelect.add(new Option(voiceLabel(voice), voiceKey(voice)));
  }
  const values = [...voiceSelect.options].map((option) => option.value);
  voiceSelect.value = values.includes(prev) ? prev : "";
  if (voiceSelect.value !== settings.voiceURI) {
    settings.voiceURI = voiceSelect.value;
    save();
  }
  updateVoiceNote();
}

function refreshVoices() {
  if (!hasSpeech) {
    voicesReady = true;
    updateVoiceNote();
    return;
  }
  voices = speechSynthesis.getVoices();
  if (voices.length) voicesReady = true;
  fillVoices();
}

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      sleepCancel = null;
      resolve(true);
    }, ms);
    sleepCancel = () => {
      clearTimeout(timer);
      sleepCancel = null;
      resolve(false);
    };
  });
}

function interruptSleep() {
  if (sleepCancel) sleepCancel();
}

function clearSessionTimer() {
  if (sessionTimer) clearTimeout(sessionTimer);
  sessionTimer = null;
}

function resumeBed() {
  try {
    const ctx = soundscape.ensure();
    if (ctx.state !== "running") ctx.resume();
  } catch (err) {
    /* the next tap tries again */
  }
  if (hasSpeech && speechSynthesis.paused) {
    try {
      speechSynthesis.resume();
    } catch (err) {
      /* ignore */
    }
  }
}

function interruptSpeech() {
  soundscape.stopVoice();
  if (speakCancel) speakCancel();
  else if (hasSpeech && (speechSynthesis.speaking || speechSynthesis.pending)) {
    try {
      speechSynthesis.cancel();
    } catch (err) {
      /* ignore */
    }
  }
}

function malePlan() {
  refreshVoices();
  return planMaleDevice(voices);
}

function showMaleNote(plan) {
  const note = $("male-note");
  if (!note) return;
  if (settings.voiceGender !== "male") {
    note.hidden = true;
    return;
  }
  note.hidden = false;
  note.className = plan.lowered ? "note warn" : "note";
  note.textContent = plan.lowered
    ? "此裝置暫無男聲，已改用較低沉的系統語音"
    : `男聲：${plan.voice?.name || "系統男聲"}`;
}

function speakDevice(text, { immediate = false, male = false } = {}) {
  if (!settings.voiceEnabled || !hasSpeech) {
    const ms = Math.max(1800, Array.from(text || "").length * 210);
    return sleep(ms);
  }
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    if (male || settings.voiceGender === "male") {
      const plan = malePlan();
      showMaleNote(plan);
      if (plan.voice) {
        utter.voice = plan.voice;
        utter.lang = plan.lang || plan.voice.lang || "zh-TW";
      } else {
        utter.lang = "zh-TW";
      }
      utter.pitch = plan.pitch;
      utter.rate = 0.9;
      utter.volume = 1;
    } else {
      const picked = chosenVoice();
      if (picked.voice) {
        utter.voice = picked.voice;
        utter.lang = picked.voice.lang || "zh-TW";
      } else {
        utter.lang = "zh-TW";
      }
      utter.volume = Math.max(0.8, settings.voiceVolume);
      utter.rate = Math.max(0.85, settings.voiceRate);
      utter.pitch = 1;
    }
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      speakCancel = null;
      resolve();
    };
    const started = performance.now();
    const budget = estimateSpeechMs(text, utter.rate);
    const timer = setTimeout(() => {
      try {
        speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
      done();
    }, budget);
    utter.onend = () => {
      if (performance.now() - started < 800) return;
      done();
    };
    utter.onerror = (event) => {
      const reason = event?.error || "";
      if (reason === "interrupted" || reason === "canceled" || reason === "cancelled") done();
      else if (performance.now() - started > 600) done();
    };
    speakCancel = () => {
      clearTimeout(timer);
      try {
        speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
      done();
    };
    const fire = () => {
      if (settled) return;
      try {
        speechSynthesis.speak(utter);
      } catch (err) {
        done();
      }
    };
    const busy = hasSpeech && (speechSynthesis.speaking || speechSynthesis.pending);
    if (immediate || !busy) fire();
    else {
      try {
        speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
      setTimeout(fire, 250);
    }
  });
}

async function requestWake() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener?.("release", () => {
      wakeLock = null;
    });
  } catch (err) {
    wakeLock = null;
  }
}

function releaseWake() {
  const held = wakeLock;
  wakeLock = null;
  held?.release?.().catch(() => {});
}

function rotateTrackIfNeeded(next) {
  if (!next.rotated || !settings.musicRotate) return;
  settings.musicTrack = (settings.musicTrack + 1) % TRACK_COUNT;
  save();
  applyControls();
  soundscape.play(settings.musicTrack);
}

function recordedRate(slider) {
  const span = (Number(slider) || 0.7) - 0.7;
  return Math.min(1.06, Math.max(0.92, 1 + span * 0.2));
}

function revealDeviceVoice(message) {
  deviceFallback = true;
  if (deviceVoice) deviceVoice.hidden = false;
  voiceNote.hidden = false;
  voiceNote.className = "note warn";
  voiceNote.textContent = message || "預錄語音無法播放，已改用此裝置的語音。";
}

function armAudio(result) {
  const unlocked = result || soundscape.unlock();
  setTimeout(async () => {
    let started = false;
    try {
      started = await unlocked.started;
    } catch (err) {
      started = false;
    }
    const state = soundscape.state();
    if (!started || state === "suspended" || state === "interrupted" || state === "closed") {
      audioHint.hidden = false;
    } else {
      audioHint.hidden = true;
    }
  }, 450);
  return unlocked;
}

function cueVoice(spec) {
  if (!settings.voiceEnabled) return;
  const token = ++cueToken;
  resumeBed();
  if (settings.voiceGender === "male") {
    try {
      speakDevice(spec.text, { immediate: true, male: true });
    } catch (err) {
      /* the line timer still moves on */
    }
    return;
  }
  const giveUp = setTimeout(() => {
    if (token !== cueToken) return;
    try {
      speakDevice(spec.text, { immediate: false });
    } catch (err) {
      /* ignore */
    }
  }, 4000);
  let ctx = null;
  try {
    ctx = soundscape.ensure();
  } catch (err) {
    return;
  }
  loadClip(ctx, "female", spec.key)
    .then((buffer) => {
      clearTimeout(giveUp);
      if (token !== cueToken) return;
      soundscape.playVoice(buffer, recordedRate(settings.voiceRate));
    })
    .catch(() => {
      clearTimeout(giveUp);
      if (token !== cueToken) return;
      revealDeviceVoice();
      try {
        speakDevice(spec.text, { immediate: false });
      } catch (err) {
        /* ignore */
      }
    });
}

function runFade(my) {
  session = { ...session, phase: "fading" };
  fadeLeft = 15;
  gapLeft = 0;
  render();
  cueVoice({ key: "closing", text: CLOSING });
  soundscape.rampDown(15);
  const tick = () => {
    if (!running || gen !== my) return;
    fadeLeft -= 1;
    if (fadeLeft <= 0) {
      soundscape.stopAll();
      running = false;
      releaseWake();
      fadeLeft = 0;
      session = idleSession();
      render();
      return;
    }
    render();
    sessionTimer = setTimeout(tick, 1000);
  };
  sessionTimer = setTimeout(tick, 1000);
}

function pump(my) {
  if (!running || gen !== my || session.phase !== "running") return;
  const line = STAGES[session.stageIndex].lines[session.lineIndex];
  gapLeft = 0;
  render();
  cueVoice({ key: `s${session.stageIndex}-l${session.lineIndex}`, text: line });
  const spoken = Math.min(12000, Math.max(5500, Array.from(line).length * 380 + 800));
  const gap = Math.max(0, settings.buffer);
  const armGap = () => {
    if (!running || gen !== my) return;
    if (gap <= 0) {
      finishLine();
      return;
    }
    let left = gap;
    const gapTick = () => {
      if (!running || gen !== my) return;
      if (left <= 0) {
        gapLeft = 0;
        finishLine();
        return;
      }
      gapLeft = left;
      render();
      left -= 1;
      sessionTimer = setTimeout(gapTick, 1000);
    };
    gapTick();
  };
  const finishLine = () => {
    if (!running || gen !== my) return;
    gapLeft = 0;
    const next = advance(session, settings.cycles);
    rotateTrackIfNeeded(next);
    session = next;
    if (session.phase === "fading") runFade(my);
    else pump(my);
  };
  sessionTimer = setTimeout(armGap, spoken);
}

function begin() {
  running = true;
  testing = false;
  gen += 1;
  clearSessionTimer();
  const my = gen;
  session = startSession();
  gapLeft = 0;
  fadeLeft = 0;
  try {
    soundscape.unlock();
    soundscape.setVolume(settings.musicVolume, settings.musicMuted);
    soundscape.play(settings.musicTrack);
  } catch (err) {
    engineEl.textContent = "引擎狀態：聲景無法啟動，語音引導仍會繼續";
  }
  requestWake();
  render();
  pump(my);
}

function onStart() {
  if (running) return;
  testToken += 1;
  const speakingNow = testing || (hasSpeech && (speechSynthesis.speaking || speechSynthesis.pending));
  if (speakingNow) {
    interruptSpeech();
    interruptSleep();
  }
  try {
    armAudio();
  } catch (err) {
    /* play() will try again */
  }
  begin();
}

function onStop() {
  if (!running) return;
  running = false;
  gen += 1;
  cueToken += 1;
  clearSessionTimer();
  interruptSpeech();
  interruptSleep();
  gapLeft = 0;
  fadeLeft = 0;
  try {
    soundscape.stopSoon(1.4);
  } catch (err) {
    /* ignore */
  }
  releaseWake();
  session = idleSession();
  render();
}

function jump(mutator) {
  if (!running || session.phase !== "running") return;
  const next = mutator(session);
  gen += 1;
  cueToken += 1;
  clearSessionTimer();
  interruptSpeech();
  interruptSleep();
  gapLeft = 0;
  rotateTrackIfNeeded(next);
  session = { ...next, phase: next.phase === "fading" ? "fading" : "running" };
  const my = gen;
  if (session.phase === "fading") runFade(my);
  else pump(my);
}

function onTest() {
  if (running || testing) return;
  const token = ++testToken;
  testing = true;
  try {
    armAudio();
  } catch (err) {
    /* the spoken clip still tries to resume the context */
  }
  render();
  cueVoice({ key: "test", text: TEST_LINE });
  setTimeout(() => {
    if (token !== testToken) return;
    testing = false;
    if (!running) render();
  }, 8000);
}

function unlockFromGesture() {
  resumeBed();
  try {
    soundscape.unlock();
  } catch (err) {
    /* AudioContext can fail before a gesture on some browsers; the button retries. */
  }
  if (hasSpeech && !voices.length) refreshVoices();
}

document.addEventListener("pointerdown", unlockFromGesture, { capture: true, passive: true });

startBtn.addEventListener("click", onStart);
stopBtn.addEventListener("click", onStop);
prevBtn.addEventListener("click", () => jump(retreat));
nextBtn.addEventListener("click", () => jump((state) => advance(state, settings.cycles)));
skipBtn.addEventListener("click", () => jump((state) => skipStage(state, settings.cycles)));
testBtn.addEventListener("click", onTest);

document.querySelectorAll("#cycles button").forEach((btn) => {
  btn.addEventListener("click", () => {
    settings.cycles = Number(btn.dataset.cycles);
    save();
    applyControls();
    render();
  });
});

bufferInput.addEventListener("input", () => {
  settings.buffer = Number(bufferInput.value);
  save();
  applyControls();
});

document.querySelectorAll("#gender button").forEach((btn) => {
  btn.addEventListener("click", () => {
    settings.voiceGender = btn.dataset.gender;
    settings.voiceURI = "";
    if (voiceSelect) voiceSelect.value = "";
    save();
    applyControls();
    updateVoiceNote();
    try {
      armAudio();
    } catch (err) {
      /* preview still speaks */
    }
    if (settings.voiceGender === "male") {
      cueToken += 1;
      try {
        soundscape.stopVoice();
      } catch (err) {
        /* ignore */
      }
      speakDevice(TEST_LINE, { immediate: true, male: true });
    } else {
      const note = $("male-note");
      if (note) note.hidden = true;
      cueVoice({ key: "test", text: TEST_LINE });
    }
  });
});

voiceSelect.addEventListener("change", () => {
  settings.voiceURI = voiceSelect.value;
  const match = listChineseVoices(voices).find((voice) => voiceKey(voice) === settings.voiceURI);
  const gender = match ? inferGender(match) : "unknown";
  if (gender === "female" || gender === "male") settings.voiceGender = gender;
  save();
  applyControls();
  updateVoiceNote();
});

voiceEnabled.addEventListener("change", () => {
  settings.voiceEnabled = voiceEnabled.checked;
  save();
  render();
});

voiceVolume.addEventListener("input", () => {
  settings.voiceVolume = Number(voiceVolume.value) / 100;
  save();
  applyControls();
});

voiceRate.addEventListener("input", () => {
  settings.voiceRate = Number(voiceRate.value) / 100;
  save();
  applyControls();
  if (!running) render();
});

document.querySelectorAll("#tracks button").forEach((btn) => {
  btn.addEventListener("click", () => {
    settings.musicTrack = Number(btn.dataset.track);
    save();
    applyControls();
    if (running && session.phase !== "fading") {
      try {
        soundscape.play(settings.musicTrack);
      } catch (err) {
        /* ignore */
      }
    }
  });
});

musicRotate.addEventListener("change", () => {
  settings.musicRotate = musicRotate.checked;
  save();
});

musicVolume.addEventListener("input", () => {
  settings.musicVolume = Number(musicVolume.value) / 100;
  save();
  applyControls();
});

musicMute.addEventListener("click", () => {
  settings.musicMuted = !settings.musicMuted;
  save();
  applyControls();
});

$("blackout-btn").addEventListener("click", () => {
  unlockFromGesture();
  blackout.hidden = false;
  blackoutHint.textContent = "";
  blackTapAt = 0;
  document.body.classList.add("blackout");
  if (running) requestWake();
});

$("blackout-exit").addEventListener("click", () => {
  const now = performance.now();
  if (blackoutHint.textContent && now - blackTapAt < 2600) {
    blackout.hidden = true;
    blackoutHint.textContent = "";
    document.body.classList.remove("blackout");
    blackTapAt = 0;
    return;
  }
  blackTapAt = now;
  blackoutHint.textContent = "再輕觸一次，離開純黑";
  setTimeout(() => {
    if (performance.now() - blackTapAt >= 2500) blackoutHint.textContent = "";
  }, 2600);
});

window.addEventListener("pageshow", resumeBed);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  resumeBed();
  if (running) requestWake();
  if (hasSpeech && speechSynthesis.paused) {
    try {
      speechSynthesis.resume();
    } catch (err) {
      /* ignore */
    }
  }
  refreshVoices();
});

if (hasSpeech) {
  speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
  refreshVoices();
  setTimeout(refreshVoices, 400);
  setTimeout(() => {
    voicesReady = true;
    refreshVoices();
  }, 1600);
} else {
  voicesReady = true;
}

prefetchVoices();
if (new URLSearchParams(location.search).has("levels")) {
  window.__bedRms = () => soundscape.phoneBand();
}
applyControls();
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
