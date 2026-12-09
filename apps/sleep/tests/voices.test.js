import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  NOTE_NO_MALE,
  NOTE_NO_FEMALE,
  estimateSpeechMs,
  inferGender,
  pickVoice,
  planMaleDevice,
  voiceLabel,
} from "../js/voices.js";

const meijia = { name: "Meijia", lang: "zh-TW", voiceURI: "com.apple.voice.compact.zh-TW.Meijia" };
const tingting = { name: "Tingting", lang: "zh-CN", voiceURI: "com.apple.voice.compact.zh-CN.Tingting" };
const yushu = { name: "Yu-shu", lang: "zh-CN", voiceURI: "com.apple.ttsbundle.siri_Yu-shu_zh-CN_compact" };
const limu = { name: "Li-mu", lang: "zh-CN", voiceURI: "com.apple.ttsbundle.siri_Li-mu_zh-CN_compact" };
const sinji = { name: "Sinji", lang: "zh-HK", voiceURI: "com.apple.voice.compact.zh-HK.Sinji" };
const iphone = [limu, tingting, yushu, sinji, meijia];

test("known iPhone voices are gendered correctly", () => {
  assert.equal(inferGender(meijia), "female");
  assert.equal(inferGender(tingting), "female");
  assert.equal(inferGender(yushu), "female");
  assert.equal(inferGender(sinji), "female");
  assert.equal(inferGender(limu), "male");
});

test("female auto-pick prefers Traditional Chinese Meijia", () => {
  const picked = pickVoice(iphone, { gender: "female" });
  assert.equal(picked.voice.name, "Meijia");
  assert.equal(picked.note, "");
  assert.match(voiceLabel(picked.voice), /女聲/);
});

test("male auto-pick uses Li-mu when present", () => {
  const picked = pickVoice(iphone, { gender: "male" });
  assert.equal(picked.voice.name, "Li-mu");
  assert.equal(picked.note, "");
  const plan = planMaleDevice(iphone);
  assert.equal(plan.voice.name, "Li-mu");
  assert.equal(plan.lowered, false);
  assert.equal(plan.lang, "zh-CN");
});

test("male plan lowers the zh-TW voice when no male exists", () => {
  const plan = planMaleDevice([meijia, tingting]);
  assert.equal(plan.voice.name, "Meijia");
  assert.equal(plan.lowered, true);
  assert.equal(plan.pitch, 0.7);
  assert.equal(plan.lang, "zh-TW");
});

test("missing male voice falls back with the promised note", () => {
  const picked = pickVoice([meijia, tingting], { gender: "male" });
  assert.equal(picked.voice.name, "Meijia");
  assert.equal(picked.note, NOTE_NO_MALE);
});

test("missing female voice falls back with a note", () => {
  const picked = pickVoice([limu], { gender: "female" });
  assert.equal(picked.voice.name, "Li-mu");
  assert.equal(picked.note, NOTE_NO_FEMALE);
});

test("an explicit voice wins, and a missing one falls back", () => {
  const exact = pickVoice(iphone, { gender: "female", voiceURI: limu.voiceURI });
  assert.equal(exact.voice.name, "Li-mu");
  assert.equal(exact.note, "");
  const missing = pickVoice(iphone, { gender: "female", voiceURI: "gone" });
  assert.equal(missing.voice.name, "Meijia");
  assert.match(missing.note, /不在此裝置上/);
});

test("speech fallback budget stays finite", () => {
  const ms = estimateSpeechMs("請輕輕閉上眼睛。", 0.7);
  assert.ok(ms >= 2800 && ms <= 20000);
});

test("user-facing copy stays in Traditional Chinese", () => {
  const files = ["index.html", "js/guide.js", "js/main.js", "manifest.json", "README.md"]
    .map((path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8"))
    .join("\n");
  const simplified = /[闭导轮语这让门过还发为时长乐体国听说现应对开关电视觉气点线圆边间缓标准续习从众来东车经级设变进选样无声后个万书]/;
  assert.equal(simplified.test(files), false);
});
