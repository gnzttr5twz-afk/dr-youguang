import assert from "node:assert/strict";
import test from "node:test";
import {
  STAGES,
  advance,
  idleSession,
  lineCount,
  nextStageLabel,
  retreat,
  sentenceLabel,
  skipStage,
  stageLabel,
  startSession,
} from "../js/guide.js";

test("one cycle advances once per line and then fades", () => {
  let state = startSession();
  let steps = 0;
  while (state.phase === "running" && steps < 500) {
    state = advance(state, 1);
    steps += 1;
  }
  assert.equal(steps, lineCount());
  assert.equal(state.phase, "fading");
});

test("two cycles rotate once between rounds", () => {
  let state = startSession();
  let rotations = 0;
  let steps = 0;
  while (state.phase === "running" && steps < 500) {
    state = advance(state, 2);
    if (state.rotated) rotations += 1;
    steps += 1;
  }
  assert.equal(rotations, 1);
  assert.equal(steps, lineCount() * 2);
  assert.equal(state.phase, "fading");
});

test("continuous play rotates into the next round", () => {
  let state = startSession();
  const total = lineCount();
  for (let i = 0; i < total - 1; i += 1) state = advance(state, 0);
  const next = advance(state, 0);
  assert.equal(next.phase, "running");
  assert.equal(next.cycle, 2);
  assert.equal(next.stageIndex, 0);
  assert.equal(next.rotated, true);
});

test("retreat and skip stay inside the script", () => {
  const started = startSession();
  assert.equal(retreat(started).lineIndex, 0);
  const second = advance(started, 3);
  assert.equal(retreat(second).lineIndex, 0);
  const skipped = skipStage(started, 3);
  assert.equal(skipped.stageIndex, 1);
  assert.equal(skipped.lineIndex, 0);
  let last = { phase: "running", cycle: 1, stageIndex: 3, lineIndex: 0 };
  assert.equal(skipStage(last, 1).phase, "fading");
  const rolled = skipStage(last, 2);
  assert.equal(rolled.cycle, 2);
  assert.equal(rolled.rotated, true);
});

test("idle labels match the standby screen", () => {
  const idle = idleSession();
  assert.equal(stageLabel(idle), "階段 0/4・待機準備");
  assert.equal(sentenceLabel(idle), "句子：-/-");
  assert.equal(nextStageLabel(idle, 3), "下一階段：階段 1/4・閉眼放鬆準備");
  assert.equal(STAGES.map((stage) => stage.title).join("|"), "閉眼放鬆準備|閉眼左右移動|閉眼畫圓|微內聚與長吐氣");
});
