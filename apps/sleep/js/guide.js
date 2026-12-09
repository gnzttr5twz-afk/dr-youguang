/** Four-stage bedtime script and the pure session stepper. */

export const STAGES = [
  {
    id: "prepare",
    title: "閉眼放鬆準備",
    hint: "先把身體交給床，呼吸放慢。",
    lines: [
      "請輕輕閉上眼睛。沒有什麼需要完成，只是讓自己休息。",
      "把肩膀慢慢放下。下巴放鬆，牙關輕輕鬆開。",
      "用鼻子緩緩吸氣，再從嘴巴安靜地吐氣。不必刻意加深。",
      "感覺床鋪托住你。這裡很安全，可以把重量交出去。",
      "若眼球移動時感到不適，就停下來，回到靜止。",
    ],
  },
  {
    id: "lateral",
    title: "閉眼左右移動",
    hint: "眼球左右緩慢移動，全程閉眼，不要用力。",
    lines: [
      "雙眼保持閉上。讓眼球很慢地移向左邊。",
      "停在那裡，輕輕呼吸一次。不要用力。",
      "再很慢地，把眼球移回中間。",
      "接著輕輕移向右邊。同樣慢，同樣輕。",
      "回到中間。再來一次：左邊，中間，右邊，中間。",
      "很好。讓眼球回到最輕鬆的位置。",
    ],
  },
  {
    id: "circle",
    title: "閉眼畫圓",
    hint: "用很小的圓，慢慢畫。覺得累就縮小。",
    lines: [
      "仍然閉著眼。想像眼前有一個很小、很慢的圓。",
      "讓眼球順時針，輕輕畫一圈。像在水面上畫。",
      "再畫一圈，更慢一些。圓不用大。",
      "換個方向，逆時針，慢慢畫回來。",
      "最後停在圓心。眼睛完全放鬆。",
    ],
  },
  {
    id: "converge",
    title: "微內聚與長吐氣",
    hint: "視線只微微內聚，接著把吐氣拉長。",
    lines: [
      "想像鼻尖前方有一點溫暖的光，很近，很柔。",
      "讓兩邊的視線輕輕朝那一點靠攏。不要用力。",
      "維持片刻，然後放鬆，視線散開。",
      "用鼻子緩緩吸氣，再把氣安靜地、拉長地吐出去。",
      "再一次。吸氣，然後長長吐氣。肩膀跟著落下。",
      "最後一次長吐氣。什麼都不必想。",
    ],
  },
];

export const IDLE_PROMPT = "閉上雙眼，放鬆身心";
export const IDLE_HINT =
  "設定循環次數與冥想曲目後，按下「開始引導」，即可閉眼跟隨語音。";
export const CLOSING =
  "引導先到這裡。音樂將輕輕淡去。你可以繼續閉著眼，慢慢睡。";

export function lineCount() {
  return STAGES.reduce((sum, stage) => sum + stage.lines.length, 0);
}

export function idleSession() {
  return { phase: "idle", cycle: 1, stageIndex: -1, lineIndex: -1 };
}

export function startSession() {
  return { phase: "running", cycle: 1, stageIndex: 0, lineIndex: 0 };
}

/** cycles: 0 means keep going. Otherwise stop after that many full rounds. */
export function advance(state, cycles) {
  const stage = STAGES[state.stageIndex];
  if (!stage) return startSession();
  if (state.lineIndex < stage.lines.length - 1) {
    return {
      phase: "running",
      cycle: state.cycle,
      stageIndex: state.stageIndex,
      lineIndex: state.lineIndex + 1,
    };
  }
  if (state.stageIndex < STAGES.length - 1) {
    return {
      phase: "running",
      cycle: state.cycle,
      stageIndex: state.stageIndex + 1,
      lineIndex: 0,
    };
  }
  if (!cycles || state.cycle < cycles) {
    return {
      phase: "running",
      cycle: state.cycle + 1,
      stageIndex: 0,
      lineIndex: 0,
      rotated: true,
    };
  }
  return {
    phase: "fading",
    cycle: state.cycle,
    stageIndex: state.stageIndex,
    lineIndex: state.lineIndex,
  };
}

export function retreat(state) {
  if (state.stageIndex < 0) return state;
  if (state.lineIndex > 0) {
    return {
      phase: "running",
      cycle: state.cycle,
      stageIndex: state.stageIndex,
      lineIndex: state.lineIndex - 1,
    };
  }
  if (state.stageIndex > 0) {
    const stageIndex = state.stageIndex - 1;
    return {
      phase: "running",
      cycle: state.cycle,
      stageIndex,
      lineIndex: STAGES[stageIndex].lines.length - 1,
    };
  }
  if (state.cycle > 1) {
    const stageIndex = STAGES.length - 1;
    return {
      phase: "running",
      cycle: state.cycle - 1,
      stageIndex,
      lineIndex: STAGES[stageIndex].lines.length - 1,
    };
  }
  return { phase: "running", cycle: state.cycle, stageIndex: 0, lineIndex: 0 };
}

export function skipStage(state, cycles) {
  if (state.stageIndex < 0) return startSession();
  if (state.stageIndex < STAGES.length - 1) {
    return {
      phase: "running",
      cycle: state.cycle,
      stageIndex: state.stageIndex + 1,
      lineIndex: 0,
    };
  }
  if (!cycles || state.cycle < cycles) {
    return {
      phase: "running",
      cycle: state.cycle + 1,
      stageIndex: 0,
      lineIndex: 0,
      rotated: true,
    };
  }
  return {
    phase: "fading",
    cycle: state.cycle,
    stageIndex: state.stageIndex,
    lineIndex: state.lineIndex,
  };
}

export function stageLabel(state) {
  if (state.phase === "fading") return "階段 4/4・準備入睡";
  if (state.stageIndex < 0 || state.phase === "idle") return "階段 0/4・待機準備";
  const stage = STAGES[state.stageIndex];
  return `階段 ${state.stageIndex + 1}/4・${stage.title}`;
}

export function cycleLabel(state, cycles) {
  const infinite = !cycles;
  if (state.phase === "idle") {
    return infinite ? "預計循環：持續播放" : `預計循環：${cycles} 輪`;
  }
  if (infinite) return `第 ${state.cycle} 輪・持續播放`;
  return `第 ${state.cycle} / ${cycles} 輪`;
}

export function sentenceLabel(state) {
  if (state.stageIndex < 0 || state.phase === "idle") return "句子：-/-";
  if (state.phase === "fading") return "句子：完成";
  const total = STAGES[state.stageIndex].lines.length;
  return `句子：${state.lineIndex + 1}/${total}`;
}

export function nextStageLabel(state, cycles) {
  if (state.phase === "fading") return "下一階段：淡出入睡";
  if (state.stageIndex < 0) return `下一階段：階段 1/4・${STAGES[0].title}`;
  if (state.stageIndex < STAGES.length - 1) {
    const next = state.stageIndex + 1;
    return `下一階段：階段 ${next + 1}/4・${STAGES[next].title}`;
  }
  if (!cycles || state.cycle < cycles) return "下一階段：下一輪・閉眼放鬆準備";
  return "下一階段：15 秒淡出入睡";
}

export function promptFor(state) {
  if (state.phase === "fading") return "慢慢睡去";
  if (state.stageIndex < 0 || state.phase === "idle") return IDLE_PROMPT;
  return STAGES[state.stageIndex].lines[state.lineIndex];
}

export function hintFor(state) {
  if (state.phase === "fading") return "音樂正在淡去。不需要做任何事。";
  if (state.stageIndex < 0 || state.phase === "idle") return IDLE_HINT;
  return STAGES[state.stageIndex].hint;
}

export function eyeMode(state) {
  if (state.phase === "fading") return "eye-fade";
  if (state.stageIndex < 0 || state.phase === "idle") return "eye-idle";
  return ["eye-prepare", "eye-lr", "eye-circle", "eye-converge"][state.stageIndex] || "eye-idle";
}
