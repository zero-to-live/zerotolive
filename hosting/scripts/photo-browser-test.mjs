// 用真的瀏覽器走一次「放照片 → 生成」，檢查瀏覽器量出來的顏色對不對。npm test 不會跑這一支（要 Playwright 與 Pillow）。
//
//   NODE_PATH=/opt/node-tools/node_modules node scripts/photo-browser-test.mjs
//
// 不用 wrangler：直接用 src/index.js 的 fetch()，資料庫是記憶體裡的（tests/fake-d1.js）。圖片用 Pillow 現畫，顏色都是已知的。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import worker from "../src/index.js";
import { CREATE_PHOTO_BYTES, CREATE_PHOTO_SIDE, LOGO_SHRINK_SIDE } from "../src/limits.js";
import { fromLch, toLch } from "../src/oklab.js";
import { readMeasure } from "../src/seen.js";
import { fakeDB } from "../tests/fake-d1.js";
import { launch } from "./look-lib.mjs";

const work = mkdtempSync(join(tmpdir(), "zl-photo-"));
execFileSync("python3", ["-c", `
import os, sys
from PIL import Image, ImageDraw
out = sys.argv[1]
# 七成紅、三成藍，很大張（要縮小）。
im = Image.new("RGB", (4000, 3000), "#c83c28"); ImageDraw.Draw(im).rectangle([2800, 0, 4000, 3000], fill="#1e5aa0"); im.save(f"{out}/two.jpg", quality=92)
# 手機直拍：存的是橫的，EXIF 說要轉 90 度。上半（轉正之後）是綠的，下半是米色的。
im = Image.new("RGB", (1600, 1200), "#e8dcc8"); ImageDraw.Draw(im).rectangle([0, 0, 800, 1200], fill="#2f7a4a"); ex = Image.Exif(); ex[0x0112] = 6; im.save(f"{out}/turned.jpg", quality=92, exif=ex)
# 透明底的 Logo：四周透明（透明的地方藏著洋紅色，不可以量進去），中間是深綠色的字塊。
im = Image.new("RGBA", (900, 300), (255, 0, 255, 0)); ImageDraw.Draw(im).rectangle([100, 80, 800, 220], fill=(20, 90, 60, 255)); im.save(f"{out}/logo-dark.png")
im = Image.new("RGBA", (400, 400), (0, 0, 0, 0)); ImageDraw.Draw(im).ellipse([60, 60, 340, 340], fill=(252, 250, 244, 255)); im.save(f"{out}/logo-light.png")
im = Image.new("RGB", (2000, 2000), "#1c2a68"); ImageDraw.Draw(im).rectangle([700, 700, 1300, 1300], fill="#ffffff"); im.save(f"{out}/logo-solid.png")
Image.new("RGB", (1200, 800), "#7a7a7a").save(f"{out}/grey.png")
# 右下角有東西、其他地方是空的。
im = Image.new("RGB", (1500, 1000), "#efeae0"); d = ImageDraw.Draw(im)
for i in range(40): d.rectangle([1050 + i * 10, 700, 1054 + i * 10, 980], fill="#b0502a" if i % 2 else "#203040")
im.save(f"{out}/corner.jpg", quality=92)
# 很難壓縮的大照片。
Image.frombytes("RGB", (700, 525), os.urandom(700 * 525 * 3)).resize((3600, 2700)).save(f"{out}/noise.jpg", quality=95)
open(f"{out}/fake.jpg", "w").write("not a picture")
`, work]);

const DB = fakeDB();
const env = { DB };
const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) if (!["connection", "expect", "transfer-encoding"].includes(key)) headers.set(key, value);
  const body = Buffer.concat(chunks);
  const answer = await worker.fetch(new Request(`http://${request.headers.host}${request.url}`, { method: request.method, headers, ...(body.length ? { body } : {}), redirect: "manual" }), env);
  response.writeHead(answer.status, { ...Object.fromEntries(answer.headers), "set-cookie": answer.headers.getSetCookie() });
  response.end(Buffer.from(await answer.arrayBuffer()));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
env.BASE_DOMAIN = `localhost:${server.address().port}`;
const HOME = `http://${env.BASE_DOMAIN}/`;

const browser = await launch();
const file = (name) => join(work, name);
// 兩個顏色在 OKLab 裡差多少（0.02 左右就幾乎看不出來）。
const gap = (a, b) => {
  const [p, q] = [toLch(`#${a}`), toLch(`#${b}`)];
  const at = ({ l, c, h }) => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  return Math.hypot(...at(p).map((value, index) => value - at(q)[index]));
};
assert.ok(gap("c83c28", fromLch(toLch("#c83c28").l, toLch("#c83c28").c, toLch("#c83c28").h).slice(1)) < 0.01);
let passed = 0;
async function check(name, run) {
  try {
    await run();
    passed += 1;
    console.log(`✔ ${name}`);
  } catch (error) {
    process.exitCode = 1;
    console.log(`✖ ${name}\n  ${error.stack}`);
  }
}

async function visit({ width, height, mobile = false, javaScriptEnabled = true }) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, javaScriptEnabled });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => !new URL(request.url()).host.endsWith(env.BASE_DOMAIN) && !/^fonts\.(googleapis|gstatic)\.com$/.test(new URL(request.url()).host) && problems.push(`連到外面：${request.url()}`));
  await page.goto(HOME);
  return { context, page, problems };
}
async function make(page, files, prompt = "小巷咖啡，在台南巷子裡賣手沖咖啡和自己烤的司康、肉桂捲，也可以外帶。") {
  for (const [name, value] of Object.entries(files)) await page.setInputFiles(`input[name="${name}"]`, [value].flat().map(file));
  if (prompt !== null) await page.fill("#prompt", prompt);
  await Promise.all([page.waitForURL(/\/done\//), page.click('form[data-create-form] button[type="submit"]')]);
  const slug = new URL(page.url()).pathname.split("/").pop();
  const content = JSON.parse(DB.raw.prepare("SELECT content FROM site_versions WHERE slug = ?").get(slug).content);
  const photos = new Map(DB.raw.prepare("SELECT * FROM photos WHERE slug = ?").all(slug).map((row) => [`upload:${row.id}`, { ...row, seen: row.seen && readMeasure(JSON.parse(row.seen)) }]));
  return { slug, content, photos };
}

for (const [label, view] of [["桌機", { width: 1280, height: 900 }], ["手機", { width: 390, height: 844, mobile: true }]]) {
  await check(`${label}：量到的顏色和畫上去的一樣，份量也對；大照片先縮小`, async () => {
    const { context, page, problems } = await visit(view);
    const { content, photos } = await make(page, { cover: "two.jpg" });
    const { seen, width, height, size } = photos.get(content.photos.hero);
    const [[first, share], [second]] = seen.c;
    assert.ok(gap(first, "c83c28") < 0.03, first);
    assert.ok(gap(second, "1e5aa0") < 0.03, second);
    assert.ok(Math.abs(share - 700) <= 30, String(share));
    assert.equal(seen.r, 133);
    assert.deepEqual([width, height], [CREATE_PHOTO_SIDE, CREATE_PHOTO_SIDE * 0.75]);
    assert.ok(size <= CREATE_PHOTO_BYTES);
    assert.ok(gap(content.palette.slice(3, 9), "c83c28") < 0.03, content.palette);
    assert.ok((await page.locator(".read .led").innerText()).includes("紅"));
    assert.deepEqual(problems, []);
    await context.close();
  });

  await check(`${label}：EXIF 要轉的照片照轉正之後的樣子量；選了多張每一張都量`, async () => {
    const { context, page, problems } = await visit(view);
    const { content, photos } = await make(page, { cover: "turned.jpg", more: ["corner.jpg", "grey.png"] });
    const { seen } = photos.get(content.photos.hero);
    assert.equal(seen.r, 75);
    assert.ok(gap(seen.c[0][0], "2f7a4a") < 0.03 || gap(seen.c[1][0], "2f7a4a") < 0.03);
    assert.ok(!["full", "ledge", "masthead", "card", "sheet"].includes(content.look.hero));
    const [corner, grey] = content.photos.gallery.map((ref) => photos.get(ref).seen);
    assert.equal(corner.f, 8, "主角在右下角");
    assert.ok(Number(corner.e[8]) > Number(corner.e[0]));
    assert.equal(grey.s, 0);
    assert.deepEqual(problems, []);
    await context.close();
  });

  await check(`${label}：透明的 Logo 只量看得到的地方，存起來還是透明的`, async () => {
    for (const [name, look, color] of [["logo-dark.png", "dark-wide", "145a3c"], ["logo-light.png", "light-mark", "fcfaf4"], ["logo-solid.png", "solid-mark", "1c2a68"]]) {
      const { context, page, problems } = await visit(view);
      const { content, photos } = await make(page, { cover: "grey.png", logo: name });
      const row = photos.get(content.photos.logo);
      assert.equal(content.photos.logoLook, look, name);
      assert.ok(gap(row.seen.c[0][0], color) < 0.03, `${name} ${row.seen.c[0][0]}`);
      assert.ok(row.seen.c.every(([hex]) => gap(hex, "ff00ff") > 0.2), "透明的地方被量進去了");
      assert.ok(Math.max(row.width, row.height) <= LOGO_SHRINK_SIDE);
      const site = await context.newPage();
      await site.goto(`http://${page.url().split("/").pop().split("?")[0]}.${env.BASE_DOMAIN}/`);
      const alpha = await site.evaluate(() => {
        const image = document.querySelector("img.logo");
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const pen = canvas.getContext("2d");
        pen.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
        return pen.getImageData(0, 0, 1, 1).data[3];
      });
      assert.equal(alpha, look.startsWith("solid") ? 255 : 0, name);
      assert.deepEqual(problems, []);
      await context.close();
    }
  });
}

await check("難壓縮的大照片也壓得進上限", async () => {
  const { context, page } = await visit({ width: 390, height: 844, mobile: true });
  const { content, photos } = await make(page, { cover: "noise.jpg" });
  assert.ok(photos.get(content.photos.hero).size <= 1_500_000);
  await context.close();
});

await check("選完馬上看得到小圖；太多張、不是照片：當場說，不送出", async () => {
  const { context, page } = await visit({ width: 390, height: 844, mobile: true });
  await page.setInputFiles('input[name="more"]', ["two.jpg", "corner.jpg"].map(file));
  await page.waitForFunction(() => document.querySelectorAll('[data-thumbs="more"] canvas').length === 2);
  await page.setInputFiles('input[name="more"]', ["two.jpg", "corner.jpg", "grey.png", "turned.jpg", "noise.jpg"].map(file));
  await page.waitForFunction(() => document.querySelector('[data-say="more"]').textContent.includes("最多放 4 張"));
  // 分兩次選會加在一起（重複的只算一張），最多四張；按 × 拿掉一張。
  assert.equal(await page.evaluate(() => document.querySelector('input[name="more"]').files.length), 4);
  await page.locator('[data-thumbs="more"] button').first().click();
  await page.waitForFunction(() => document.querySelector('input[name="more"]').files.length === 3);
  await page.setInputFiles('input[name="cover"]', file("fake.jpg"));
  await page.waitForFunction(() => document.querySelector('[data-say="cover"]').textContent.includes("打不開"));
  await page.fill("#prompt", "店");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  assert.equal(page.url(), HOME);
  // 只打空白：在瀏覽器裡就擋下來，照片還在。
  await page.setInputFiles('input[name="cover"]', file("two.jpg"));
  await page.fill("#prompt", "   ");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  assert.equal(page.url(), HOME);
  assert.equal(await page.evaluate(() => document.querySelector("#cover").files.length), 1);
  await context.close();
});

await check("手機：每一個要按的地方都夠大，沒有左右捲", async () => {
  const { context, page } = await visit({ width: 390, height: 844, mobile: true });
  const small = await page.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]),textarea,button,summary")].filter((element) => element.getClientRects().length && element.getBoundingClientRect().height < 43.5).map((element) => element.outerHTML.slice(0, 80)));
  assert.deepEqual(small, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await context.close();
});

await check("介紹太短：先問還沒說到的，照片留著，只問一次", async () => {
  const { context, page, problems } = await visit({ width: 390, height: 844, mobile: true });
  await page.setInputFiles('input[name="cover"]', file("two.jpg"));
  await page.fill("#prompt", "小巷咖啡，在台南");
  await page.click('form[data-create-form] button[type="submit"]');
  assert.deepEqual(await page.locator(".ask input:visible").evaluateAll((list) => list.map((input) => input.name)), ["ask-items", "ask-story", "ask-how"]);
  assert.equal(await page.evaluate(() => document.activeElement.name), "ask-items");
  assert.equal(await page.locator('input[name="cover"]').evaluate((input) => input.files.length), 1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ask-mobile.png` });
  // 連按兩下的第二下不算；在答案裡按 Enter 是到下一題。
  await page.click('form[data-create-form] button[type="submit"]');
  await page.waitForTimeout(700);
  assert.equal(page.url(), HOME);
  await page.fill("#ask-items", "手沖咖啡、司康");
  await page.press("#ask-items", "Enter");
  assert.equal(await page.evaluate(() => document.activeElement.name), "ask-story");
  await Promise.all([page.waitForURL(/\/done\//), page.click('form[data-create-form] button[type="submit"]')]);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM photos WHERE slug = ?").get(new URL(page.url()).pathname.split("/").pop()).n, 1);
  assert.deepEqual(problems, []);
  await context.close();
});

await check("介紹太短：只問沒說到的；可以整個略過；寫得夠多或都說過了就不問", async () => {
  const { context, page } = await visit({ width: 1280, height: 900 });
  await page.fill("#prompt", "花店，賣花束和乾燥花");
  await page.click('form[data-create-form] button[type="submit"]');
  assert.deepEqual(await page.locator(".ask input:visible").evaluateAll((list) => list.map((input) => input.name)), ["ask-story", "ask-how"]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ask-desktop.png`, fullPage: true });
  await page.fill("#ask-story", "打到一半不想寫");
  await page.waitForTimeout(700);
  await Promise.all([page.waitForURL(/\/done\//), page.click("[data-skip]")]);
  assert.ok(!DB.raw.prepare("SELECT content FROM site_versions WHERE slug = ?").get(new URL(page.url()).pathname.split("/").pop()).content.includes("打到一半"));
  for (const prompt of ["小巷咖啡，在台南巷子裡賣手沖咖啡和自己烤的司康、肉桂捲，也可以外帶。", "手工皂和蠟燭，可以預約"]) {
    await page.goto(HOME);
    await page.fill("#prompt", prompt);
    await Promise.all([page.waitForURL(/\/done\//), page.click('form[data-create-form] button[type="submit"]')]);
  }
  await context.close();
});

await check("按上一頁回來：舊的答案看得到，不會藏著送出去", async () => {
  const { context, page } = await visit({ width: 390, height: 844, mobile: true });
  await page.fill("#prompt", "小巷咖啡");
  await page.click('form[data-create-form] button[type="submit"]');
  await page.waitForTimeout(700);
  await page.fill("#ask-items", "司康 80 元");
  await Promise.all([page.waitForURL(/\/done\//), page.click('form[data-create-form] button[type="submit"]')]);
  await page.goBack();
  assert.equal(await page.locator("#ask-items").evaluate((input) => Boolean(input.value) && !input.checkVisibility()), false);
  await context.close();
});

await check("沒有腳本：照片原樣送出，網站照做", async () => {
  const { context, page } = await visit({ width: 390, height: 844, mobile: true, javaScriptEnabled: false });
  const { content, photos } = await make(page, { cover: "turned.jpg", logo: "logo-dark.png" });
  assert.equal(photos.get(content.photos.hero).seen, null);
  assert.equal(content.photos.logoLook, "any-wide");
  assert.ok((await page.locator(".read").innerText()).includes("沒有讀到照片的顏色"));
  await context.close();
});

await check("完成頁：後來放的封面也量，並且帶去「照你的照片配的」", async () => {
  const { context, page, problems } = await visit({ width: 390, height: 844, mobile: true });
  const { slug } = await make(page, {});
  await page.setInputFiles("#photo", file("two.jpg"));
  await Promise.all([page.waitForNavigation(), page.click('form[data-photo-form] button[type="submit"]')]);
  assert.ok(gap(JSON.parse(DB.raw.prepare("SELECT seen FROM photos WHERE slug = ?").get(slug).seen).c[0][0], "c83c28") < 0.03);
  await Promise.all([page.waitForURL(/\/edit\//), page.click("text=看看照我的照片配的樣子")]);
  assert.ok(await page.locator(".mine").count() >= 2);
  assert.deepEqual(problems, []);
  await context.close();
});

await browser.close();
server.close();
rmSync(work, { recursive: true, force: true });
console.log(`\n${passed} 項通過`);
