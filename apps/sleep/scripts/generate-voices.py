#!/usr/bin/env python3
"""Pre-render the fixed guidance with Taiwanese neural voices.

Female: zh-TW-HsiaoChenNeural, slow and a little lower, like a mother.
Male: zh-TW-YunJheNeural, the calm Taiwanese male neural voice.
Pauses are written as ellipses, because this endpoint rejects SSML break tags.
"""

import asyncio
import json
import subprocess
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "voice"
FEMALE = "zh-TW-HsiaoChenNeural"
MALE = "zh-TW-YunJheNeural"
TEST_LINE = "你好，我是助眠引導。請閉上眼睛，慢慢呼吸。"


def clips_from_guide():
    raw = subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            """
import { STAGES, CLOSING } from './js/guide.js';
const clips = [];
STAGES.forEach((stage, s) => stage.lines.forEach((line, l) => clips.push({ key: `s${s}-l${l}`, text: line })));
clips.push({ key: 'closing', text: CLOSING });
clips.push({ key: 'test', text: '你好，我是助眠引導。請閉上眼睛，慢慢呼吸。' });
process.stdout.write(JSON.stringify(clips));
""",
        ],
        cwd=ROOT,
    )
    return json.loads(raw)


def soften(text):
    # The Edge endpoint rejects raw SSML breaks (close code 1007).
    # Ellipses become natural breaths in these neural voices.
    return (
        text.replace("。", "。……")
        .replace("，", "，……")
        .replace("、", "、……")
        .replace("：", "：……")
    )


async def synth(text, voice, rate, pitch, path):
    comm = edge_tts.Communicate(soften(text), voice, rate=rate, pitch=pitch, volume="+0%")
    await comm.save(str(path))


async def render_one(sem, gender, voice, rate, pitch, clip):
    dest = OUT / gender / f"{clip['key']}.mp3"
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 4000:
        print(f"keep {gender}/{clip['key']} {dest.stat().st_size}")
        return
    async with sem:
        last_error = None
        for attempt in range(6):
            try:
                await synth(clip["text"], voice, rate, pitch, dest)
                if dest.stat().st_size < 2500:
                    raise RuntimeError(f"short file {dest.stat().st_size}")
                print(f"ok {gender}/{clip['key']} {dest.stat().st_size}")
                return
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                print(f"retry {gender}/{clip['key']} {exc}", file=sys.stderr)
                await asyncio.sleep(1.6 * (attempt + 1))
        raise RuntimeError(f"failed {gender}/{clip['key']}: {last_error}")


async def main():
    clips = clips_from_guide()
    sem = asyncio.Semaphore(1)
    jobs = []
    for clip in clips:
        jobs.append(render_one(sem, "female", FEMALE, "-32%", "-4Hz", clip))
        jobs.append(render_one(sem, "male", MALE, "-28%", "-3Hz", clip))
    await asyncio.gather(*jobs)
    manifest = {
        "femaleVoice": FEMALE,
        "maleVoice": MALE,
        "femaleStyle": "rate -32%, pitch -4Hz, clause breaks",
        "maleStyle": "rate -28%, pitch -3Hz, clause breaks",
        "clips": [clip["key"] for clip in clips],
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(clips) * 2} clips")


if __name__ == "__main__":
    asyncio.run(main())
