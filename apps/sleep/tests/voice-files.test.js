import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { STAGES } from "../js/guide.js";

const manifestUrl = new URL("../voice/manifest.json", import.meta.url);

test("both recorded voices include every guidance line", { skip: !existsSync(manifestUrl) && "voice manifest not generated yet" }, () => {
  const manifest = JSON.parse(readFileSync(manifestUrl, "utf8"));
  assert.equal(manifest.femaleVoice, "zh-TW-HsiaoChenNeural");
  assert.equal(manifest.maleVoice, "zh-TW-YunJheNeural");
  const keys = ["closing", "test"];
  STAGES.forEach((stage, stageIndex) => {
    stage.lines.forEach((_, lineIndex) => keys.push(`s${stageIndex}-l${lineIndex}`));
  });
  assert.deepEqual(manifest.clips, keys);
  for (const gender of ["female", "male"]) {
    for (const key of keys) {
      const file = new URL(`../voice/${gender}/${key}.mp3`, import.meta.url);
      assert.equal(existsSync(file), true, `${gender}/${key}`);
      assert.ok(statSync(file).size > 2500, `${gender}/${key} is too small`);
    }
  }
});
