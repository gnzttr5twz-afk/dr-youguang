import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir = process.env.SHOT_DIR || "/tmp/dr-shots";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

async function run(name, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    locale: "zh-TW",
  });
  const page = await context.newPage();
  const logs = [];
  page.on("console", (msg) => logs.push(`[${msg.type()}] ${msg.text()}`));
  page.on("pageerror", (error) => logs.push(`[pageerror] ${error.message}`));
  await page.goto("http://127.0.0.1:5173/?debug=1", { waitUntil: "networkidle" });
  await page.getByTestId("consent-checkbox").check();
  await page.getByTestId("consent-continue").click();
  await page.getByTestId("load-samples").click();
  await page.waitForFunction(
    () => document.body.innerText.includes("已偵測特徵點") || document.body.innerText.includes("自動特徵") || document.body.innerText.includes("沒有偵測"),
    null,
    { timeout: 45000 },
  );
  await page.screenshot({ path: path.join(outDir, `${name}_photos.png`), fullPage: true });
  const photoText = await page.locator(".photo-card").allInnerTexts();
  await page.getByTestId("goto-plan").click();
  await page.waitForTimeout(1500);
  const markerCount = await page.locator(".marker").count();
  await page.screenshot({ path: path.join(outDir, `${name}_plan.png`), fullPage: true });
  await page.getByTestId("group-nose").click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, `${name}_plan_nose_off.png`) });
  await page.getByTestId("group-nose").click();
  let sideMarkers = 0;
  let manualDots = 0;
  if (await page.getByRole("button", { name: "側面", exact: true }).count()) {
    await page.getByRole("button", { name: "側面", exact: true }).first().click();
    await page.waitForTimeout(600);
    await page.locator(".stage").scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const profile = [
      [0.162, 0.505],
      [0.175, 0.595],
      [0.17, 0.64],
      [0.195, 0.705],
    ];
    for (const [nx, ny] of profile) {
      const pos = await page.evaluate(({ nx, ny }) => {
        const img = document.querySelector(".stage img");
        if (!img) return null;
        const rect = img.getBoundingClientRect();
        return { x: rect.left + nx * rect.width, y: rect.top + ny * rect.height };
      }, { nx, ny });
      if (pos) await page.mouse.click(pos.x, pos.y);
      await page.waitForTimeout(150);
    }
    sideMarkers = await page.locator(".marker").count();
    manualDots = await page.locator(".manual-dot").evaluateAll((els) =>
      els.map((el) => ({ key: el.getAttribute("data-key"), x: el.getAttribute("data-x"), y: el.getAttribute("data-y") })),
    );
    await page.screenshot({ path: path.join(outDir, `${name}_plan_side.png`), fullPage: true });
    await page.getByRole("button", { name: "正面", exact: true }).first().click();
  }
  if (name === "phone") {
    await page.getByRole("button", { name: "規則" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, "phone_rules.png"), fullPage: true });
    await page.getByRole("button", { name: "關閉" }).click();
  }
  await page.getByTestId("goto-simulate").click();
  await page.waitForSelector("[data-testid=sim-after]", { timeout: 30000 });
  await page.waitForTimeout(400);
  const diff = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll(".ba img")];
    if (imgs.length < 2) return { error: "missing images", count: imgs.length };
    const [after, before] = imgs;
    await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((resolve) => img.addEventListener("load", resolve, { once: true })))));
    const w = 180;
    const h = Math.round((before.naturalHeight / before.naturalWidth) * w);
    const paint = (img) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    };
    const a = paint(after);
    const b = paint(before);
    let acc = 0;
    const bands = [0, 0, 0, 0];
    const bandN = [0, 0, 0, 0];
    for (let i = 0; i < a.length; i += 4) {
      const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
      acc += d;
      const y = Math.floor(i / 4 / w);
      const band = y < h * 0.35 ? 0 : y < h * 0.55 ? 1 : y < h * 0.75 ? 2 : 3;
      bands[band] += d;
      bandN[band] += 1;
    }
    return {
      mad: acc / (a.length / 4),
      bands: bands.map((sum, index) => sum / bandN[index]),
    };
  });
  await page.screenshot({ path: path.join(outDir, `${name}_simulate.png`), fullPage: true });
  await page.getByRole("button", { name: "左右並排" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `${name}_simulate_split.png`), fullPage: true });
  await page.addStyleTag({ content: ".actionbar{visibility:hidden}" });
  const compare = page.locator(".sbs");
  if (await compare.count()) await compare.screenshot({ path: path.join(outDir, `${name}_compare.png`) });
  if (await page.getByRole("button", { name: "側面", exact: true }).count()) {
    await page.getByRole("button", { name: "側面", exact: true }).first().click();
    await page.waitForTimeout(800);
    if (await page.locator(".sbs").count()) await page.locator(".sbs").screenshot({ path: path.join(outDir, `${name}_compare_side.png`) });
  }
  await page.addStyleTag({ content: ".actionbar{visibility:visible}" });
  await page.getByTestId("goto-export").click({ force: true });
  await page.waitForSelector("[data-testid=sheet-preview]", { timeout: 20000 });
  await page.screenshot({ path: path.join(outDir, `${name}_export.png`), fullPage: true });
  const summary = {
    name,
    photoText,
    markerCount,
    sideMarkers,
    manualDots,
    diff,
    bodySnippet: (await page.locator("body").innerText()).slice(0, 1500),
    logs: logs.filter((line) => /error|fail|Error|pageerror/i.test(line)).slice(0, 30),
  };
  fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(summary, null, 2));
  await context.close();
}

await run("phone", { width: 390, height: 844 });
await run("tablet", { width: 1024, height: 1366 });
await browser.close();
console.log("shots written", outDir);
