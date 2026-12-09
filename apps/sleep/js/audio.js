/** 432 Hz bedtime beds synthesized in the browser. Voice clips play on the same graph. */

const BOWLS = [216, 288, 324, 432];
export const TRACK_COUNT = 5;

/** Original 432 Hz pentatonic phrase. Not a borrowed lullaby. */
const BOX_MELODY = [
  540, 486, 540, 648,
  720, 648, 540, 486,
  432, 486, 540, 648,
  540, 432, 324, 324,
];
const BOX_STEP = 1.9;

function enablePlaybackSession() {
  try {
    const session = navigator.audioSession;
    if (session && session.type !== "playback") session.type = "playback";
  } catch (err) {
    /* iOS 16 and older have no audio session API */
  }
}

enablePlaybackSession();

export function createSoundscape() {
  let ctx = null;
  let musicGain = null;
  let fadeGain = null;
  let voiceGain = null;
  let voiceLevel = 1;
  let voiceHalt = null;
  let current = null;
  let trackIndex = 0;
  let volume = 0.48;
  let muted = false;
  let stopToken = 0;
  let didUnlock = false;
  let brownA = null;
  let brownB = null;
  let meter = null;
  let shoreBuffer = null;
  let shoreLoading = null;

  function ensure() {
    enablePlaybackSession();
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    musicGain = ctx.createGain();
    musicGain.gain.value = muted ? 0 : volume;
    fadeGain = ctx.createGain();
    fadeGain.gain.value = 1;
    voiceGain = ctx.createGain();
    voiceGain.gain.value = voiceLevel;
    const voicePresence = ctx.createBiquadFilter();
    voicePresence.type = "peaking";
    voicePresence.frequency.value = 3200;
    voicePresence.Q.value = 0.85;
    voicePresence.gain.value = -4.5;
    const voiceLowpass = ctx.createBiquadFilter();
    voiceLowpass.type = "lowpass";
    voiceLowpass.frequency.value = 3600;
    voiceLowpass.Q.value = 0.6;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.28;
    const master = ctx.createGain();
    master.gain.value = 0.85;
    musicGain.connect(fadeGain);
    voiceGain.connect(voicePresence);
    voicePresence.connect(voiceLowpass);
    voiceLowpass.connect(fadeGain);
    fadeGain.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    meter = ctx.createAnalyser();
    meter.fftSize = 4096;
    meter.smoothingTimeConstant = 0.8;
    master.connect(meter);
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function unlock() {
    enablePlaybackSession();
    const context = ensure();
    const pending = context.state === "running" ? Promise.resolve() : context.resume();
    // A single silent sample satisfies the gesture. Do not loop a tone:
    // iOS restarts a short HTML loop with a gap, and a 216 Hz sine then
    // sounds like a telephone disconnect beep on top of every bed.
    if (!didUnlock) {
      const buf = context.createBuffer(1, 1, context.sampleRate);
      const src = context.createBufferSource();
      src.buffer = buf;
      src.connect(context.destination);
      src.start();
      didUnlock = true;
    }
    const started = Promise.resolve(pending).then(() => context.state === "running").catch(() => false);
    loadShore().catch(() => {});
    return { started, context };
  }

  function loadShore() {
    ensure();
    if (shoreBuffer) return Promise.resolve(shoreBuffer);
    if (!shoreLoading) {
      shoreLoading = fetch("./audio/pebble-shore.mp3")
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
        .then((buffer) => {
          shoreBuffer = buffer;
          return buffer;
        })
        .catch((err) => {
          shoreLoading = null;
          throw err;
        });
    }
    return shoreLoading;
  }

  function applyVolume() {
    if (!musicGain || !ctx) return;
    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(muted ? 0 : volume, now, 0.06);
  }

  function setVolume(next, isMuted) {
    volume = Math.min(1, Math.max(0, Number(next) || 0));
    muted = Boolean(isMuted);
    applyVolume();
  }

  function resetFade() {
    if (!fadeGain || !ctx) return;
    const now = ctx.currentTime;
    fadeGain.gain.cancelScheduledValues(now);
    fadeGain.gain.setValueAtTime(1, now);
  }

  function rampDown(seconds) {
    ensure();
    const now = ctx.currentTime;
    const dur = Math.max(0.05, seconds);
    fadeGain.gain.cancelScheduledValues(now);
    fadeGain.gain.setValueAtTime(Math.max(0.0001, fadeGain.gain.value), now);
    fadeGain.gain.linearRampToValueAtTime(0.0001, now + dur);
  }

  function brownBuffers() {
    if (brownA) return { brownA, brownB };
    const make = () => {
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 12);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        last = last * 0.996 + (Math.random() * 2 - 1) * 0.018;
        data[i] = last;
      }
      let peak = 0;
      for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
      const scale = peak > 0 ? 0.45 / peak : 1;
      const fade = Math.floor(sampleRate * 0.2);
      for (let i = 0; i < length; i += 1) {
        let gain = scale;
        if (i < fade) gain *= i / fade;
        else if (i > length - 1 - fade) gain *= (length - 1 - i) / fade;
        data[i] *= gain;
      }
      return buffer;
    };
    brownA = make();
    brownB = make();
    return { brownA, brownB };
  }

  function loopBrown(api, destination, amount) {
    const buffers = brownBuffers();
    const mix = api.ctx.createGain();
    mix.gain.value = amount;
    mix.connect(destination);
    api.keep(mix);
    [buffers.brownA, buffers.brownB].forEach((buffer, index) => {
      const src = api.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(mix);
      src.start(api.ctx.currentTime + (index === 0 ? 0 : buffer.duration / 2));
      api.keep(src);
    });
  }

  function makeBus(build) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.connect(musicGain);
    const nodes = [];
    const timeouts = [];
    let dead = false;
    const api = {
      ctx,
      out,
      dead: () => dead,
      keep(node) {
        nodes.push(node);
        return node;
      },
      later(fn, ms) {
        if (dead) return;
        const id = setTimeout(() => {
          if (!dead) fn();
        }, ms);
        timeouts.push(id);
      },
    };
    build(api);
    return {
      fadeIn(seconds) {
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(out.gain.value, now);
        out.gain.linearRampToValueAtTime(1, now + seconds);
      },
      stop(seconds) {
        dead = true;
        timeouts.forEach((id) => clearTimeout(id));
        const now = ctx.currentTime;
        const dur = Math.max(0.05, seconds);
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now);
        out.gain.linearRampToValueAtTime(0.0001, now + dur);
        setTimeout(() => {
          nodes.forEach((node) => {
            try {
              node.stop?.();
            } catch (err) {
              /* already stopped */
            }
            try {
              node.disconnect?.();
            } catch (err) {
              /* already disconnected */
            }
          });
          try {
            out.disconnect();
          } catch (err) {
            /* already disconnected */
          }
        }, dur * 1000 + 40);
      },
    };
  }

  function sine(api, freq, amount, destination = api.out) {
    const osc = api.ctx.createOscillator();
    const gain = api.ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.value = amount;
    osc.connect(gain);
    gain.connect(destination);
    osc.start();
    api.keep(osc);
    api.keep(gain);
    return { osc, gain };
  }

  function strike(api, freq, partials, amps, seconds, peakScale) {
    if (api.dead()) return;
    const now = api.ctx.currentTime + 0.03;
    partials.forEach((partial, index) => {
      const osc = api.ctx.createOscillator();
      const gain = api.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq * partial;
      const peak = Math.max(0.0002, amps[index] * peakScale);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.4, seconds - index * 0.35));
      osc.connect(gain);
      gain.connect(api.out);
      osc.start(now);
      osc.stop(now + seconds + 0.2);
      api.keep(osc);
      api.keep(gain);
    });
  }

  function buildBowls(api) {
    const bed = api.ctx.createGain();
    bed.gain.value = 1;
    bed.connect(api.out);
    api.keep(bed);
    [108, 216, 324, 432].forEach((freq, index) => {
      const amount = [0.05, 0.042, 0.028, 0.018][index];
      sine(api, freq, amount, bed);
      sine(api, freq * 1.004, amount * 0.45, bed);
    });
    const lfo = api.ctx.createOscillator();
    const lfoGain = api.ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 0.18;
    lfo.connect(lfoGain);
    lfoGain.connect(bed.gain);
    lfo.start();
    api.keep(lfo);
    api.keep(lfoGain);
    const loop = () => {
      strike(api, BOWLS[Math.floor(Math.random() * BOWLS.length)], [1, 2.02, 2.98, 4.16, 5.48], [0.11, 0.05, 0.024, 0.011, 0.005], 8, 1);
      api.later(loop, 12000 + Math.random() * 7000);
    };
    api.later(loop, 2200);
  }

  function bloom(api, destination, freq, partials, amps, attack, release, when) {
    if (api.dead()) return;
    partials.forEach((partial, index) => {
      const osc = api.ctx.createOscillator();
      const gain = api.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq * partial;
      const peak = Math.max(0.00015, amps[index]);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(peak, when + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + attack + release);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(when);
      osc.stop(when + attack + release + 0.08);
      api.keep(osc);
      api.keep(gain);
    });
  }

  function buildMusicBox(api) {
    const bed = api.ctx.createGain();
    bed.gain.value = 1;
    bed.connect(api.out);
    api.keep(bed);
    sine(api, 108, 0.026, bed);
    sine(api, 216, 0.018, bed);
    sine(api, 216.35, 0.009, bed);
    const phrase = BOX_MELODY.length * BOX_STEP;
    const playPhrase = () => {
      if (api.dead()) return;
      const start = api.ctx.currentTime + 0.12;
      BOX_MELODY.forEach((note, index) => {
        const when = start + index * BOX_STEP;
        bloom(api, bed, note, [1, 2], [0.028, 0.006], 0.1, 2.9, when);
        bloom(api, bed, note / 2, [1], [0.014], 0.3, 4.4, when);
      });
      api.later(playPhrase, phrase * 1000);
    };
    api.later(playPhrase, 600);
  }

  function buildStrings(api) {
    const sway = api.ctx.createGain();
    sway.gain.value = 1;
    const color = api.ctx.createBiquadFilter();
    color.type = "lowpass";
    color.frequency.value = 2200;
    color.Q.value = 0.4;
    sway.connect(color);
    color.connect(api.out);
    api.keep(sway);
    api.keep(color);
    // Partials from 324 Hz up are what a phone speaker can actually move.
    [
      [324, 0.05],
      [325.5, 0.028],
      [432, 0.042],
      [434.2, 0.022],
      [540, 0.026],
      [542, 0.014],
      [648, 0.016],
    ].forEach(([freq, amount]) => sine(api, freq, amount, sway));
    const lfo = api.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const depth = api.ctx.createGain();
    depth.gain.value = 0.14;
    lfo.connect(depth);
    depth.connect(sway.gain);
    lfo.start();
    api.keep(lfo);
    api.keep(depth);
  }

  function buildSoftRain(api) {
    const high = api.ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 320;
    high.Q.value = 0.5;
    const low = api.ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1800;
    low.Q.value = 0.35;
    const level = api.ctx.createGain();
    level.gain.value = 0.48;
    high.connect(low);
    low.connect(level);
    level.connect(api.out);
    api.keep(high);
    api.keep(low);
    api.keep(level);
    loopBrown(api, high, 1.15);
    const breath = api.ctx.createOscillator();
    breath.frequency.value = 0.08;
    const breathDepth = api.ctx.createGain();
    breathDepth.gain.value = 0.06;
    breath.connect(breathDepth);
    breathDepth.connect(level.gain);
    breath.start();
    api.keep(breath);
    api.keep(breathDepth);
    sine(api, 432, 0.018, api.out);
  }

  function buildTide(api) {
    const level = api.ctx.createGain();
    level.gain.value = 1.05;
    level.connect(api.out);
    api.keep(level);
    loadShore()
      .then((buffer) => {
        if (api.dead()) return;
        const src = api.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.connect(level);
        src.start();
        api.keep(src);
      })
      .catch(() => {
        if (api.dead()) return;
        const high = api.ctx.createBiquadFilter();
        high.type = "highpass";
        high.frequency.value = 280;
        const low = api.ctx.createBiquadFilter();
        low.type = "lowpass";
        low.frequency.value = 1800;
        high.connect(low);
        low.connect(level);
        api.keep(high);
        api.keep(low);
        loopBrown(api, high, 0.8);
      });
  }

  function startTrack(index) {
    return makeBus((api) => {
      if (index === 0) buildBowls(api);
      else if (index === 1) buildMusicBox(api);
      else if (index === 2) buildStrings(api);
      else if (index === 3) buildSoftRain(api);
      else buildTide(api);
    });
  }

  function play(index) {
    ensure();
    stopToken += 1;
    resetFade();
    const prev = current;
    trackIndex = ((Number(index) % TRACK_COUNT) + TRACK_COUNT) % TRACK_COUNT;
    current = startTrack(trackIndex);
    current.fadeIn(prev ? 2.4 : 1.5);
    if (prev) prev.stop(2.4);
  }

  function setVoiceVolume(next) {
    voiceLevel = Math.min(1, Math.max(0, Number(next) || 0));
    if (!voiceGain || !ctx) return;
    voiceGain.gain.setTargetAtTime(voiceLevel, ctx.currentTime, 0.05);
  }

  function stopVoice() {
    if (voiceHalt) voiceHalt();
  }

  function playVoice(buffer, playbackRate = 1) {
    ensure();
    stopVoice();
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const rate = Math.min(1.08, Math.max(0.9, playbackRate || 1));
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.03);
    src.connect(gain);
    gain.connect(voiceGain);
    src.start();
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        voiceHalt = null;
        resolve();
      };
      const timer = setTimeout(finish, (buffer.duration / rate) * 1000 + 280);
      src.onended = () => {
        clearTimeout(timer);
        finish();
      };
      voiceHalt = () => {
        clearTimeout(timer);
        try {
          src.stop();
        } catch (err) {
          /* already stopped */
        }
        finish();
      };
    });
  }

  function stopSoon(seconds) {
    const token = ++stopToken;
    if (!ctx) return;
    rampDown(seconds);
    setTimeout(() => {
      if (token !== stopToken) return;
      if (current) current.stop(0.05);
      current = null;
    }, Math.max(0.05, seconds) * 1000 + 40);
  }

  function stopAll() {
    stopToken += 1;
    stopVoice();
    if (current) current.stop(0.15);
    current = null;
    if (ctx) rampDown(0.2);
  }

  return {
    ensure,
    unlock,
    setVolume,
    setVoiceVolume,
    play,
    playVoice,
    stopVoice,
    rampDown,
    stopSoon,
    stopAll,
    state() {
      return ctx ? ctx.state : "closed";
    },
    phoneBand() {
      if (!meter || !ctx) return 0;
      const bins = meter.frequencyBinCount;
      const data = new Float32Array(bins);
      meter.getFloatFrequencyData(data);
      const nyquist = ctx.sampleRate / 2;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < bins; i += 1) {
        const hz = (i * nyquist) / bins;
        if (hz < 300 || hz > 4000) continue;
        const db = data[i];
        if (!Number.isFinite(db) || db < -100) continue;
        const mag = 10 ** (db / 20);
        sum += mag * mag;
        count += 1;
      }
      return count ? Math.sqrt(sum / count) : 0;
    },
    getTrack() {
      return trackIndex;
    },
  };
}
