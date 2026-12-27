import { boxFor, rowsOf } from "../src/site/gallery.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CREATE_JS, MEASURE, UPLOAD_JS } from "../src/browser.js";
import { normalize } from "../src/content.js";
import { describeChanges, lookChoices, parseFields, toFields } from "../src/edit.js";
import { editPage } from "../src/edit-pages.js";
import { generate } from "../src/generate.js";
import worker from "../src/index.js";
import { CREATE_BYTES, MORE_MAX, PHOTO_MAX, PHOTOS_PER_SITE, PHOTOS_TOTAL_MAX, SEEN_MAX } from "../src/limits.js";
import { AXIS_IDS, compose, distance, lookKey, parseKey, valid } from "../src/look.js";
import { donePage, siteIcon, sitePage } from "../src/pages.js";
import { contrast, isPhotoPalette, paletteCss, paletteOf, PALETTE_IDS, PHOTO_KIND_LETTERS, photoCode, SURFACES } from "../src/palettes.js";
import { explain, FOCUS, isFrom, LOGO_LOOKS, logoLook, lookFacts, placePictures, readMeasure, readSeen } from "../src/seen.js";
import { siteCss } from "../src/site-css.js";
import { siteBody } from "../src/site-html.js";
import { fakeDB, png } from "./fake-d1.js";

// 客戶放照片 → 量到的樣子 → 配色與排法 → 網站。瀏覽器真的量出來的顏色在 scripts/photo-browser-test.mjs 檢查（要 Playwright）。

const PROMPT = "小巷咖啡，在台南巷子裡賣手沖咖啡和自己烤的司康、肉桂捲，週一公休。";
const ID = (n) => String(n).padStart(32, "0");
// 固定的亂數，測試每次都一樣。
function random(seed = 1) {
  let state = seed;
  return (max) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) % max;
  };
}
const hex = (next) => Array.from({ length: 3 }, () => next(256).toString(16).padStart(2, "0")).join("");
const MEASURED = { c: [["2e201a", 412], ["8a4b22", 300], ["504e4c", 194], ["5c7394", 54]], l: 33, k: 44, s: 13, v: 2, w: 40, e: "245233222", b: 35, f: 5, t: 0, d: 83, g: 1, o: 0, r: 150 };
const DARK = MEASURED;
const BRIGHT = { ...MEASURED, c: [["e9e4dc", 700], ["b9c7b0", 180], ["6f8f5a", 80]], l: 86, s: 12, d: 2, g: 70, w: 5 };
const VIVID = { ...MEASURED, c: [["fcc426", 640], ["de3e3c", 180], ["f06e54", 160]], l: 82, s: 78, v: 66, d: 3, g: 50, w: 80 };
const GREY = { ...MEASURED, c: [["909090", 500], ["272727", 300], ["e1e1e1", 200]], l: 52, s: 0, v: 0, w: 0, d: 40 };
const RED_LOGO = { ...MEASURED, c: [["d73d27", 800], ["fef4e7", 120]], l: 62, s: 80, v: 80, w: 80, t: 33, d: 0, g: 14, o: 0, r: 100 };
const shot = (n, role, seen, extra = {}) => ({ id: ID(n), role, type: "image/jpeg", width: 1600, height: 1067, turned: false, alpha: false, bytes: new Uint8Array(1), seen, vision: null, ...extra });
const mapOf = (shots) => new Map(shots.map((one) => [one.id, one]));
const lookOf = async (shots, prompt = PROMPT) => (await generate({}, { prompt, shots })).content;

describe("量到的東西一律不可信", () => {
  it("合規的原樣收下；多出來的欄位不收", () => {
    assert.deepEqual(readMeasure(MEASURED), MEASURED);
    assert.deepEqual(readMeasure({ ...MEASURED, html: "<script>", __proto__: { l: 5 } }), MEASURED);
  });

  it("格式、範圍、型別不對就整份丟掉，不會出錯", () => {
    const bad = [null, 3, "x", [], {}, { ...MEASURED, c: [] }, { ...MEASURED, c: "2e201a" }, { ...MEASURED, c: Array(7).fill(["2e201a", 10]) }, { ...MEASURED, c: [["#2e201a", 10]] }, { ...MEASURED, c: [["2E201A", 10]] }, { ...MEASURED, c: [["red;}", 10]] }, { ...MEASURED, c: [["2e201a", 0]] }, { ...MEASURED, c: [["2e201a", 1e9]] }, { ...MEASURED, c: [["2e201a", 10, 3]] }, { ...MEASURED, c: [[{ toString: () => "2e201a" }, 10]] }, { ...MEASURED, e: "12345678" }, { ...MEASURED, e: "12345678x" }, { ...MEASURED, e: 123456789 }];
    for (const key of ["l", "k", "s", "v", "w", "b", "f", "t", "d", "g", "o", "r"]) for (const value of [undefined, null, "5", 1.5, NaN, Infinity, -101, 99999, [5], {}]) bad.push({ ...MEASURED, [key]: value });
    for (const value of bad) assert.equal(readMeasure(value), null, JSON.stringify(value));
  });

  it("隱藏欄位：太長、不是 JSON、張數太多都當作沒有；一張不對只丟那一張", () => {
    const none = { logo: null, cover: null, more: [] };
    for (const raw of [undefined, null, "", 5, "{", "null", "[]", '"x"', "x".repeat(SEEN_MAX + 1), JSON.stringify({ cover: MEASURED }) + " ".repeat(SEEN_MAX), new Blob(["x"])]) assert.deepEqual(readSeen(raw), none, String(raw).slice(0, 20));
    assert.deepEqual(readSeen(JSON.stringify({ more: Array(MORE_MAX + 1).fill(MEASURED) })).more, []);
    assert.deepEqual(readSeen(JSON.stringify({ logo: { l: "<" }, cover: MEASURED, more: [null, MEASURED, 3] })), { logo: null, cover: MEASURED, more: [null, MEASURED, null] });
    // 六張都量滿也放得進上限。
    const full = { ...MEASURED, c: Array(6).fill(["2e201a", 1000]), w: -100, r: 2000 };
    assert.ok(JSON.stringify({ logo: full, cover: full, more: Array(MORE_MAX).fill(full) }).length < SEEN_MAX);
  });
});

describe("照片配出來的顏色", () => {
  it("任何三個顏色都看得清楚：五種底、每一種字 4.5 以上，按鈕看得出來；包含極端值與幾千組亂數", () => {
    const next = random(9);
    const edge = ["000000", "ffffff", "808080", "777777", "ff0000", "00ff00", "0000ff", "ffff00", "00ffff", "ff00ff", "010101", "fefefe"];
    const list = edge.flatMap((a) => edge.flatMap((b) => [[a, b, edge[next(edge.length)]]]));
    while (list.length < 2500) list.push([hex(next), hex(next), hex(next)]);
    for (const colors of list) {
      for (const letter of PHOTO_KIND_LETTERS) {
        const id = photoCode(letter, ...colors.map((color) => `#${color}`));
        const palette = paletteOf(id);
        for (const name of SURFACES) {
          const s = palette.surfaces[name];
          for (const [ink, on] of [["ink", "bg"], ["muted", "bg"], ["mark", "bg"], ["on-btn", "btn"], ["on-card", "card"], ["card-muted", "card"], ["card-mark", "card"]]) {
            assert.match(s[ink], /^#[0-9a-f]{6}$/);
            assert.ok(contrast(s[ink], s[on]) >= 4.5, `${id} ${name} ${ink}/${on} ${contrast(s[ink], s[on])}`);
          }
        }
        assert.ok(contrast(palette.brand, palette.on) >= 3, id);
      }
    }
  });

  it("代號是固定的格式：別的寫法都不收，也變不成 CSS；normalize() 留得住，再整理一次不變", () => {
    const good = "pd-8a4b22-3f3938-5c7394";
    assert.ok(isPhotoPalette(good));
    for (const bad of ["", "pd", "px-8a4b22-3f3938-5c7394", "pd-8a4b22-3f3938", "pd-8A4B22-3f3938-5c7394", `${good} `, `${good}\n`, `${good}-000000`, "pd-8a4b2g-3f3938-5c7394", "pd-8a4b22-3f3938-5c7394;}", 5, null, {}, [good]]) {
      assert.equal(isPhotoPalette(bad), false, String(bad));
      assert.equal(paletteOf(bad), null, String(bad));
    }
    const { look } = compose("food", "x");
    const content = normalize({ template: "food", name: "店", hero: { headline: ["標題"] }, look, palette: good });
    assert.equal(content.palette, good);
    assert.deepEqual(normalize(content), content);
    const key = lookKey("food", content.look, good);
    assert.deepEqual(parseKey(key), { template: "food", look: content.look, palette: good });
    assert.ok(siteCss(key).css.includes(paletteCss(good)));
    assert.equal(siteCss(key.replace("pd-", "pq-")), null);
    // 亂寫的顏色換成固定的配色，不會出錯。
    assert.ok(PALETTE_IDS.includes(normalize({ template: "food", name: "店", hero: { headline: ["標題"] }, palette: "pd-zzzzzz-3f3938-5c7394" }).palette));
  });

  it("黑白照片：整站黑白灰，不發明顏色", () => {
    for (const letter of ["l", "d"]) {
      for (const surface of Object.values(paletteOf(photoCode(letter, "#909090", "#808080", "#909090")).surfaces)) {
        for (const color of Object.values(surface)) {
          const parts = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
          assert.ok(Math.max(...parts) - Math.min(...parts) <= 6, color);
        }
      }
    }
  });
});

describe("照片 → 樣子", () => {
  it("同一句話、不同的照片：深淺與顏色跟著照片，網站彼此差很多；同樣的照片永遠一樣", async () => {
    const list = [];
    for (const [seen, kind] of [[DARK, "dark"], [BRIGHT, "light"], [VIVID, "sat"], [GREY, "light"]]) {
      const content = await lookOf([shot(1, "cover", seen)]);
      assert.equal(paletteOf(content.palette).kind, kind, JSON.stringify(seen.c));
      assert.ok(isPhotoPalette(content.palette) && valid("food", content.look, content.palette));
      assert.deepEqual(await lookOf([shot(1, "cover", seen)]), content);
      list.push(content);
    }
    for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) assert.ok(distance(a, b) >= 0.4, `${distance(a, b)}`);
  });

  it("Logo 的顏色優先當主色；有顏色的 Logo 換掉，網站就跟著換", async () => {
    const cover = shot(1, "cover", BRIGHT);
    const red = await lookOf([cover, shot(2, "logo", RED_LOGO)]);
    const green = await lookOf([cover, shot(2, "logo", { ...RED_LOGO, c: [["186244", 900]], v: 20, w: -10 })]);
    assert.equal(red.palette.slice(3, 9), "d73d27");
    assert.equal(green.palette.slice(3, 9), "186244");
    assert.ok(distance(red, green) > 0.2);
    // 黑白的 Logo 不搶：主色還是照片裡的。
    const plain = await lookOf([cover, shot(2, "logo", { ...GREY, r: 100, t: 60 })]);
    assert.equal(plain.palette, (await lookOf([cover])).palette);
  });

  it("限制一定守住：很滿的照片不壓字、直的不放滿版、解析度低的不放大（試很多組）", async () => {
    const next = random(3);
    for (let round = 0; round < 400; round += 1) {
      const busy = round % 3 === 0;
      const tall = round % 3 === 1;
      const small = round % 3 === 2;
      const seen = { ...MEASURED, c: Array.from({ length: 1 + next(6) }, () => [hex(next), 1 + next(900)]), l: next(101), s: next(101), v: next(101), d: next(101), g: next(101), w: next(201) - 100, f: next(9), b: busy ? 80 + next(21) : next(60), e: busy ? "999999999" : "111111111", r: tall ? 40 + next(49) : 100 + next(150) };
      const size = small ? { width: 700, height: 500 } : tall ? { width: 900, height: 1600 } : { width: 1600, height: 1000 };
      const template = round % 2 ? "我們是居家清潔公司" : PROMPT;
      const content = await lookOf([shot(1, "cover", seen, size)], `${template}${round}`);
      assert.ok(valid(content.template, content.look, content.palette));
      assert.deepEqual(normalize(content), content);
      assert.notEqual(content.look.photo, "duo");
      if (busy) assert.ok(!["full", "overlap"].includes(content.look.hero), content.look.hero);
      if (tall) assert.ok(!["full", "ledge", "masthead", "card", "sheet"].includes(content.look.hero), content.look.hero);
      if (small) assert.ok(!["full", "ledge", "masthead", "card", "sheet"].includes(content.look.hero), content.look.hero);
    }
  });

  it("沒有量到（沒有腳本）：照片照放，樣子看那句話，配色是固定的那些", async () => {
    const content = await lookOf([shot(1, "cover", null), shot(2, "more", null)]);
    assert.equal(content.photos.hero, `upload:${ID(1)}`);
    assert.deepEqual(content.photos.gallery, [`upload:${ID(2)}`]);
    assert.ok(PALETTE_IDS.includes(content.palette));
    assert.deepEqual(content.photos.focus, {});
  });

  it("沒有照片：和以前一模一樣", async () => {
    const content = await lookOf([]);
    const { look, palette } = compose("food", PROMPT, { photo: true, items: content.items.list.length });
    assert.deepEqual([content.look, content.palette], [look, palette]);
    assert.equal(content.photos.hero, "stock:food-1");
  });

  it("照片放哪裡：封面當封面，其他進相簿；三張以上最不雜亂的放故事旁邊；沒給封面就挑最撐得住的；作品全部留在作品區；不放到品項上", async () => {
    const more = [80, 20, 60, 50].map((b, index) => shot(index + 2, "more", { ...MEASURED, b }));
    const full = placePictures([shot(1, "cover", MEASURED), ...more], "food");
    assert.equal(full.hero, `upload:${ID(1)}`);
    assert.equal(full.story, `upload:${ID(3)}`);
    assert.deepEqual(full.gallery, [2, 4, 5].map((n) => `upload:${ID(n)}`));
    const none = placePictures([shot(2, "more", MEASURED, { width: 400, height: 300 }), shot(3, "more", MEASURED)], "service");
    assert.deepEqual([none.hero, none.gallery], [`upload:${ID(3)}`, [`upload:${ID(2)}`]]);
    const works = placePictures(more, "portfolio");
    assert.deepEqual([works.hero, works.story, works.gallery.length], ["", "", 4]);
    const content = await lookOf([shot(1, "cover", MEASURED), ...more]);
    assert.ok(content.items.list.every((item) => item.photo === ""));
    // 自己的照片沒有「示意圖」，也不混進示意照片。
    const html = siteBody(content, "http://x");
    assert.doesNotMatch(html, /示意圖|\/_z\/stock\//);
    // 只放 Logo 的時候，示意照片還在（有標籤）。
    const only = await lookOf([shot(9, "logo", RED_LOGO)]);
    assert.equal(only.photos.hero, "stock:food-1");
    assert.equal(only.photos.logo, `upload:${ID(9)}`);
  });

  it("主角的位置變成固定的 class；沒有行內樣式", async () => {
    const content = await lookOf([shot(1, "cover", { ...MEASURED, f: 2 })]);
    assert.equal(content.photos.focus[ID(1)], FOCUS[2]);
    const html = siteBody(content, "http://x");
    assert.match(html, new RegExp(`at-${FOCUS[2]}[" ]`));
    assert.doesNotMatch(html, /\sstyle=|<script/i);
    for (const focus of [{ [ID(1)]: "x;}" }, { "../x": "tl" }, { [ID(7)]: "tl" }, "tl", [["tl"]]]) assert.deepEqual(normalize({ ...content, photos: { ...content.photos, focus } }).photos.focus, {});
  });
});

describe("Logo", () => {
  it("怎麼放看量到的：深的字放淺底、淺的字放深底、自己有底的直接放；不知道深淺就墊中間調", () => {
    assert.equal(logoLook({ seen: { ...RED_LOGO, r: 300 }, alpha: true }), "dark-wide");
    assert.equal(logoLook({ seen: { ...RED_LOGO, g: 98, d: 0, t: 70 }, alpha: true }), "light-mark");
    assert.equal(logoLook({ seen: { ...RED_LOGO, t: 0 }, alpha: false }), "solid-mark");
    assert.equal(logoLook({ seen: null, alpha: true, width: 900, height: 200 }), "any-wide");
    assert.equal(logoLook({ seen: null, alpha: false, width: 300, height: 300 }), "solid-mark");
  });

  it("每一種 Logo × 每一種深淺都畫得出來：頁首與頁尾各一張，替代文字是店名，沒有腳本", async () => {
    for (const look of LOGO_LOOKS) {
      for (const seen of [DARK, BRIGHT, VIVID]) {
        const base = await lookOf([shot(1, "cover", seen), shot(2, "logo", RED_LOGO)]);
        const content = normalize({ ...base, photos: { ...base.photos, logoLook: look } });
        assert.equal(content.photos.logoLook, look);
        const response = sitePage(content, "http://x");
        const html = await response.text();
        assert.equal(html.split(`src="/_z/photo/${ID(2)}"`).length - 1, 2, look);
        assert.doesNotMatch(html, /<script|\sstyle=/i);
        assert.doesNotMatch(response.headers.get("content-security-policy"), /script-src/);
        assert.equal(html.includes(`<link rel="icon" href="/_z/photo/${ID(2)}">`), look === "solid-mark");
      }
    }
    const content = await lookOf([shot(2, "logo", RED_LOGO)]);
    assert.equal(normalize({ ...content, photos: { ...content.photos, logoLook: "<b>" } }).photos.logoLook, "any-mark");
    assert.equal(normalize({ ...content, photos: { ...content.photos, logo: "https://evil.example/x.png" } }).photos.logo, "");
    assert.equal(siteIcon(content).headers.get("content-type"), "image/svg+xml; charset=utf-8");
  });
});

describe("瀏覽器的腳本", () => {
  it("不連外、不碰 Cookie、不用 eval 或 innerHTML；語法正確", () => {
    for (const source of [CREATE_JS, UPLOAD_JS]) {
      assert.doesNotMatch(source, /fetch|XMLHttpRequest|cookie|eval|innerHTML|outerHTML|document\.write|location|https?:|import|localStorage|sessionStorage|postMessage|new Function|\.src\b/);
      new Function(source);
    }
  });

  it("量出來的一定通過伺服器的檢查：純色、透明、一個像素、亂數", () => {
    const measure = new Function(`${MEASURE};return measure`)();
    const next = random(5);
    for (const [w, h, paint] of [[96, 64, () => [200, 60, 40, 255]], [64, 96, () => [0, 0, 0, 0]], [1, 1, () => [255, 255, 255, 255]], [96, 5, () => [next(256), next(256), next(256), next(256)]], [80, 80, (x) => (x < 40 ? [20, 40, 160, 255] : [255, 255, 255, 0])]]) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i += 1) data.set(paint(i % w), i * 4);
      for (const isLogo of [false, true]) {
        const found = measure(data, w, h, isLogo);
        // 寬高比（r）是腳本照原圖的大小另外加上的。
        if (found) assert.ok(readMeasure(JSON.parse(JSON.stringify({ ...found, r: 150 }))), `${w}x${h}`);
      }
    }
    const red = new Uint8ClampedArray(96 * 64 * 4).map((_, i) => [200, 60, 40, 255][i % 4]);
    assert.deepEqual(measure(red, 96, 64, false).c.map(([color]) => color), ["c83c28"]);
  });
});

// ---------- 整條路：送出表單 → 資料庫 → 完成頁 → 網站 ----------

const BASE = "sites.test";
const HOME = `https://${BASE}`;
const envOf = (extra = {}) => ({ BASE_DOMAIN: BASE, DB: fakeDB(), ...extra });
async function submit(env, fields, { files = {}, seen, headers = {}, length } = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (seen !== undefined) form.append("seen", typeof seen === "string" ? seen : JSON.stringify(seen));
  // 瀏覽器沒選檔案的格子會送一個空的檔案。
  for (const key of ["logo", "cover", "more"]) {
    const list = [files[key] ?? []].flat();
    if (!list.length) form.append(key, new File([], ""));
    for (const [index, file] of list.entries()) form.append(key, file instanceof File ? file : new File([file], `${key}-${index + 1}.png`, { type: "image/png" }));
  }
  for (const file of files.small ?? []) form.append("small", new File([file], "s.png"));
  const packed = new Response(form);
  const body = Buffer.from(await packed.arrayBuffer());
  return worker.fetch(new Request(`${HOME}/`, { method: "POST", redirect: "manual", body, headers: { "content-type": packed.headers.get("content-type"), "content-length": String(length ?? body.length), origin: HOME, "sec-fetch-site": "same-origin", ...headers } }), env);
}
const rows = (env, table) => env.DB.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const empty = (env) => assert.deepEqual(["sites", "site_versions", "photos"].map((table) => rows(env, table)), [0, 0, 0]);
const opened = (response) => {
  assert.equal(response.status, 303);
  const slug = /^\/done\/([a-z0-9-]+)/.exec(response.headers.get("location"))[1];
  return { slug, cookie: response.headers.get("set-cookie").split(";")[0] };
};
const read = (env, slug) => JSON.parse(env.DB.raw.prepare("SELECT v.content FROM sites s JOIN site_versions v ON v.slug = s.slug AND v.version = s.live_version WHERE s.slug = ?").get(slug).content);
const get = (env, path, { host = BASE, cookie = "" } = {}) => worker.fetch(new Request(`https://${host}${path}`, { headers: { ...(cookie ? { cookie } : {}) }, redirect: "manual" }), env);
const act = (env, path, fields, cookie) => {
  const body = fields instanceof FormData ? fields : new URLSearchParams(fields);
  const packed = new Response(body);
  return packed.arrayBuffer().then((buffer) => worker.fetch(new Request(`${HOME}${path}`, { method: "POST", redirect: "manual", body: buffer, headers: { "content-type": packed.headers.get("content-type"), "content-length": String(buffer.byteLength), origin: HOME, "sec-fetch-site": "same-origin", cookie } }), env));
};

describe("生成時一起放照片", () => {
  it("網站、第一版、照片一次寫進去；去掉附加資料；網站上看得到；完成頁說讀到什麼、所以怎麼做", async () => {
    const env = envOf();
    const response = await submit(env, { prompt: PROMPT }, { files: { logo: png(300, 300, { alpha: true }), cover: png(1600, 1067, { extra: "SECRET-GPS" }), more: [png(800, 800), png(900, 700)] }, seen: { logo: RED_LOGO, cover: DARK, more: [BRIGHT, VIVID] } });
    const { slug, cookie } = opened(response);
    assert.deepEqual(["sites", "site_versions", "photos"].map((table) => rows(env, table)), [1, 1, 4]);
    for (const { bytes } of env.DB.raw.prepare("SELECT bytes FROM photos").all()) assert.ok(!Buffer.from(bytes).includes("SECRET-GPS"));
    const content = read(env, slug);
    assert.equal(content.palette.slice(0, 9), "pd-d73d27");
    const site = await get(env, "/", { host: `${slug}.${BASE}` });
    const html = await site.text();
    assert.doesNotMatch(html, /<script|示意圖|\sstyle=/i);
    assert.doesNotMatch(site.headers.get("content-security-policy"), /script-src/);
    assert.ok(html.includes(content.palette));
    for (const id of new Set([...html.matchAll(/\/_z\/photo\/([0-9a-f]{32})/g)].map((match) => match[1]))) assert.equal((await get(env, `/_z/photo/${id}`, { host: `${slug}.${BASE}` })).status, 200);
    const done = await (await get(env, `/done/${slug}`, { cookie })).text();
    assert.ok(done.includes("<h2>照片告訴我們的事</h2>"));
    assert.ok(done.includes("照片偏暗，所以用深色的底，主色是 Logo 的"));
    assert.ok(done.includes('fill="#d73d27"'));
    assert.doesNotMatch(done, /\sstyle=/i);
    // 別人看不到。
    assert.doesNotMatch(await (await get(env, `/done/${slug}`)).text(), /照片告訴我們的事/);
  });

  it("沒有腳本：照片照收，沒有量到的就老實說沒讀到顏色", async () => {
    const env = envOf();
    const { slug, cookie } = opened(await submit(env, { prompt: PROMPT, seen: "" }, { files: { cover: png(900, 600) } }));
    assert.ok(PALETTE_IDS.includes(read(env, slug).palette));
    const done = await (await get(env, `/done/${slug}`, { cookie })).text();
    assert.ok(done.includes("這次沒有讀到照片的顏色"));
    assert.doesNotMatch(done, /照片偏暗|照片明亮/);
  });

  it("亂寫的量測結果：當作沒有，網站照做", async () => {
    for (const seen of ["{", "<script>", { cover: { ...DARK, c: [["</style>", 5]] } }, "9".repeat(5000)]) {
      const env = envOf();
      const { slug } = opened(await submit(env, { prompt: PROMPT }, { files: { cover: png(900, 600) }, seen }));
      assert.ok(PALETTE_IDS.includes(read(env, slug).palette));
      assert.equal(env.DB.raw.prepare("SELECT seen FROM photos").get().seen, null);
    }
  });

  it("一張不行就全部不做，說出是哪一張；字還在，並且說照片要重選；檔名只會是文字", async () => {
    const text = (await import("node:buffer")).Buffer.from("not a picture at all, sorry");
    for (const [files, words, status] of [
      [{ cover: png(900, 600), more: [png(800, 600), new File([text], '"><img src=x>.png')] }, "其他照片第 2 張（&quot;&gt;&lt;img src=x&gt;.png）不能用", 415],
      [{ cover: png(150, 150) }, "封面照片（cover-1.png）不能用", 400],
      [{ logo: png(40, 40) }, "Logo（logo-1.png）不能用：Logo 的寬和高都要有 48 像素以上。", 400],
      [{ cover: png(900, 600).subarray(0, 60) }, "封面照片（cover-1.png）不能用", 400],
      [{ cover: Buffer.concat([png(900, 600), Buffer.from("PK zip")]) }, "封面照片（cover-1.png）不能用", 400],
      [{ more: Array(MORE_MAX + 1).fill(png(300, 300)) }, `其他照片最多 ${MORE_MAX} 張，你選了 ${MORE_MAX + 1} 張。`, 400],
      [{ logo: [png(300, 300), png(300, 300)] }, "Logo最多 1 張", 400],
      [{ cover: png(800, 700, { noise: true }) }, "太大了", 413],
      [{ cover: png(690, 690, { noise: true }), more: [png(690, 690, { noise: true }), png(690, 690, { noise: true }), png(690, 690, { noise: true })] }, "照片加起來太大了", 413],
    ]) {
      const env = envOf();
      const response = await submit(env, { prompt: PROMPT, contact: "0912-345-678" }, { files });
      const html = await response.text();
      assert.equal(response.status, status, words);
      assert.ok(html.includes(words), `${words}：${/role="alert">([\s\S]*?)<\/p>/.exec(html)?.[1]}`);
      if (html.includes(`>${PROMPT}</textarea>`)) assert.ok(html.includes("照片要再選一次"));
      assert.doesNotMatch(html, /<img/);
      empty(env);
    }
    assert.ok(CREATE_BYTES < 4 * PHOTO_MAX);
  });

  it("字不對：不處理照片，字留著，說照片要再選一次", async () => {
    const env = envOf();
    const response = await submit(env, { prompt: " ", contact: "0912-345-678" }, { files: { cover: png(900, 600) } });
    const html = await response.text();
    assert.equal(response.status, 400);
    assert.ok(html.includes("請先寫一兩句話") && html.includes("照片要再選一次") && html.includes('value="0912-345-678"'));
    empty(env);
  });

  it("整個請求太大、沒說長度、說謊的長度、別的網站送來的：都不收，什麼都沒寫", async () => {
    for (const [options, status] of [
      [{ length: 99_999_999 }, 413],
      [{ length: "" }, 400],
      [{ length: "1e3" }, 400],
      [{ headers: { origin: "https://evil.example" } }, 403],
      [{ headers: { origin: `https://site-x.${BASE}` } }, 403],
    ]) {
      const env = envOf();
      assert.equal((await submit(env, { prompt: PROMPT }, { files: { cover: png(300, 300) }, ...options })).status, status);
      empty(env);
    }
  });

  it("全部網站的空間滿了：不做，請他先不放照片；沒有照片的還是可以做", async () => {
    const env = envOf();
    env.DB.raw.exec("INSERT INTO sites (slug, live_version, created_at) VALUES ('full', 1, 0)");
    env.DB.raw.exec(`PRAGMA ignore_check_constraints = ON`);
    env.DB.raw.prepare("INSERT INTO photos (id, slug, content_type, size, width, height, created_at, bytes) VALUES (?, 'full', 'image/png', ?, 1, 1, 0, x'00')").run(ID(5), PHOTOS_TOTAL_MAX);
    const response = await submit(env, { prompt: PROMPT }, { files: { cover: png(300, 300) } });
    assert.equal(response.status, 503);
    assert.ok((await response.text()).includes("放照片的空間滿了"));
    assert.deepEqual([rows(env, "sites"), rows(env, "photos")], [1, 1]);
    assert.equal((await submit(env, { prompt: PROMPT })).status, 303);
  });

  it("照片寫到一半出錯：整個交易退回，沒有半個網站", async () => {
    const env = envOf();
    env.DB.raw.exec("CREATE TRIGGER boom BEFORE INSERT ON photos WHEN (SELECT COUNT(*) FROM photos) = 1 BEGIN SELECT RAISE(ABORT, 'boom'); END");
    const response = await submit(env, { prompt: PROMPT }, { files: { cover: png(300, 300), more: [png(300, 300)] } });
    // 說得出來要再試一次，客戶寫的字留在表單裡。
    assert.equal(response.status, 503);
    assert.ok((await response.text()).includes(PROMPT));
    empty(env);
  });
});

describe("照片的形狀與表單的上限", () => {
  const shot = (form) => ({ form, html: "" });
  it("相簿：緊貼的排法每張都排到、順序不變；一樣大的格子挑最不吃虧的框", () => {
    const forms = ["9x16", "3x4", "1x1", "4x3", "16x9", "3x1"];
    for (let count = 1; count <= 6; count += 1) {
      const shots = forms.slice(0, count).map(shot);
      assert.deepEqual(rowsOf(shots).flat(), shots);
    }
    assert.equal(boxFor([shot("1x1"), shot("1x1")]), "1x1");
    assert.equal(boxFor([shot("4x5"), shot("4x5")]), "4x5");
    assert.equal(boxFor([shot("3x2"), shot("3x2")]), "3x2");
  });

  it("normalize()：形狀只收清單上的、而且是這份內容用到的照片；picked 只會是真假", () => {
    const [id, other] = ["a".repeat(32), "b".repeat(32)];
    const photos = (extra) => normalize({ name: "店", hero: { headline: ["店"] }, photos: { hero: `upload:${id}`, ...extra } }).photos;
    assert.deepEqual(photos({ shape: { [id]: "4x3" }, picked: true }).shape, { [id]: "4x3" });
    for (const shape of [{ [id]: "4x3;}" }, { [id]: "99x1" }, { [other]: "4x3" }, "4x3", null, { __proto__: { [id]: "4x3" } }]) assert.deepEqual(photos({ shape }).shape, {});
    for (const picked of ["是", 1, {}, null]) assert.equal(typeof photos({ picked }).picked, "boolean");
  });

  it("沒給封面：說得出是從照片裡挑的", async () => {
    const env = envOf();
    const { slug, cookie } = opened(await submit(env, { prompt: PROMPT }, { files: { more: [png(1600, 1067)] }, seen: { more: [DARK] } }));
    assert.equal(read(env, slug).photos.picked, true);
    assert.ok((await (await get(env, `/done/${slug}`, { cookie })).text()).includes("你沒有指定封面"));
  });

  it("讀不到內容的照片（還在雲端）：說出是哪一張，不會默默少一張", async () => {
    const env = envOf();
    const response = await submit(env, { prompt: PROMPT }, { files: { cover: Buffer.alloc(0) } });
    assert.equal(response.status, 400);
    assert.match(await response.text(), /封面照片（[^）]+）是空的/);
    empty(env);
  });

  it("塞很多個小欄位：拆表單之前就擋掉", async () => {
    const env = envOf();
    const form = new FormData();
    form.append("prompt", PROMPT);
    for (let index = 0; index < 60; index += 1) form.append("x", "");
    const response = await act(env, "/", form);
    assert.equal(response.status, 400);
    empty(env);
  });
});

describe("Logo 走完整條路", () => {
  it("完成頁放上、換掉、拿掉、回到上一版、修改時留著、用不到就清掉", async () => {
    const env = envOf();
    const { slug, cookie } = opened(await submit(env, { prompt: PROMPT }));
    const host = `${slug}.${BASE}`;
    const put = async (slot, bytes, seen) => {
      const form = new FormData();
      form.append("slot", slot);
      form.append("seen", JSON.stringify(seen));
      form.append("photo", new File([bytes], "x.png"));
      assert.equal((await act(env, `/done/${slug}/photo`, form, cookie)).status, 303);
      return read(env, slug);
    };
    const before = read(env, slug);
    const first = await put("logo", png(120, 60, { alpha: true }), { ...RED_LOGO, r: 200 });
    assert.equal(first.photos.logoLook, "dark-wide");
    // 後來才放的 Logo 不會自己換掉樣子：只給一條去換的路，照片配的排在最前面。
    assert.deepEqual([first.look, first.palette], [before.look, before.palette]);
    const done = await (await get(env, `/done/${slug}`, { cookie })).text();
    assert.ok(done.includes("現在網站的顏色還不是照這些照片配的") && done.includes(`/edit/${slug}#f-look`));
    assert.ok(done.includes("<span>Logo</span>"));
    const form = await (await get(env, `/edit/${slug}`, { cookie })).text();
    assert.ok(form.includes("照你的照片配的</span>") && form.includes("照你的照片配的顏色（"));
    assert.doesNotMatch(form, /\sstyle=|<script/i);
    // 沒有改就送出：一個字都不變。
    const source = normalize(read(env, slug));
    const second = await put("logo", png(200, 200), { ...RED_LOGO, t: 0 });
    assert.equal(second.photos.logoLook, "solid-mark");
    assert.equal(rows(env, "photos"), 2);
    assert.equal((await get(env, `/_z/photo/${first.photos.logo.slice(7)}`, { host })).status, 404);
    // 回到上一版：原本的 Logo 回來。
    const versions = env.DB.raw.prepare("SELECT live_version AS live, prev_version AS prev FROM sites WHERE slug = ?").get(slug);
    assert.equal((await act(env, `/edit/${slug}/restore`, { live: String(versions.live), prev: String(versions.prev) }, cookie)).status, 303);
    assert.deepEqual(normalize(read(env, slug)), source);
    assert.equal((await get(env, `/_z/photo/${first.photos.logo.slice(7)}`, { host })).status, 200);
    // 拿掉：網站上沒有了，照片在上一版裡先留著；再發布一次就真的刪掉。
    assert.equal((await act(env, `/done/${slug}/photo/remove`, { slot: "logo", was: first.photos.logo }, cookie)).status, 303);
    const gone = read(env, slug);
    assert.deepEqual([gone.photos.logo, gone.photos.logoLook], ["", ""]);
    assert.doesNotMatch(await (await get(env, "/", { host })).text(), /\/_z\/photo\//);
    await put("hero", png(900, 600), DARK);
    assert.deepEqual(env.DB.raw.prepare("SELECT id FROM photos").all().map(({ id }) => id), [read(env, slug).photos.hero.slice(7)]);
  });

  it("草稿：選照片配的樣子 → 預覽 → 發布；Logo、焦點都留著，改動清單用白話說", async () => {
    const env = envOf();
    const { slug, cookie } = opened(await submit(env, { prompt: PROMPT }, { files: { cover: png(1600, 1067), logo: png(300, 300) }, seen: { cover: DARK, logo: { ...RED_LOGO, t: 0 }, more: [] } }));
    const live = normalize(read(env, slug));
    const shots = new Map(env.DB.raw.prepare("SELECT id, width, height, seen FROM photos").all().map((row) => [row.id, { ...row, seen: JSON.parse(row.seen) }]));
    const choices = lookChoices(live, shots);
    const other = choices.find((choice) => choice.photo && !choice.now);
    const page = await (await get(env, `/edit/${slug}`, { cookie })).text();
    const basis = /name="basis" value="([^"]+)"/.exec(page)[1];
    const saved = await act(env, `/edit/${slug}`, { ...toFields(live, shots), basis, look: other.key }, cookie);
    assert.equal(saved.headers.get("location"), `/edit/${slug}/review`);
    const review = await (await get(env, `/edit/${slug}/review`, { cookie })).text();
    assert.ok(review.includes("整個網站換一個樣子"));
    const preview = new URL((await get(env, `/edit/${slug}/preview`, { cookie })).headers.get("location"));
    const shown = await (await worker.fetch(new Request(preview), env)).text();
    assert.ok(shown.includes(`${preview.pathname}/photo/${live.photos.logo.slice(7)}`));
    assert.doesNotMatch(shown, /<script/);
    const at = /name="at" value="(\d+)"/.exec(review)[1];
    assert.equal((await act(env, `/edit/${slug}/publish`, { at }, cookie)).status, 303);
    const now = normalize(read(env, slug));
    assert.deepEqual(now.photos, live.photos);
    assert.deepEqual([now.look, now.palette], [other.look, other.palette]);
  });
});

describe("修改表單與說明", () => {
  it("量得到顏色：照片配的三個排前面，再四個一般的，現在的樣子一定在；原樣送回來一個字都不變", async () => {
    for (const seen of [DARK, BRIGHT, VIVID, GREY]) {
      const shots = [shot(1, "cover", seen), shot(2, "logo", RED_LOGO)];
      const content = await lookOf(shots);
      const map = mapOf(shots);
      const choices = lookChoices(content, map);
      assert.ok(choices.filter((choice) => choice.photo).length >= 2);
      assert.equal(choices.filter((choice) => choice.now).length, 1);
      assert.equal(new Set(choices.map((choice) => choice.key)).size, choices.length);
      for (const choice of choices) for (const palette of choice.palettes) assert.ok(valid(content.template, choice.look, palette), `${choice.key} ${palette}`);
      const parsed = parseFields(new URLSearchParams(toFields(content, map)), content, map);
      assert.deepEqual(normalize(parsed.content), content);
      const html = await editPage({ slug: "site-x", source: content, shots: map, fields: toFields(content, map), errors: {}, basis: "1", draft: false }).text();
      assert.doesNotMatch(html, /\sstyle=|<script/i);
      for (const choice of choices) assert.ok(html.includes(`.pal-${choice.slot}`) || html.includes(`pal-${choice.slot}"`));
      // 照片拿掉之後（沒有量到的東西了），照片的配色還是留得住。
      const bare = parseFields(new URLSearchParams(toFields(content, new Map())), content, new Map());
      assert.deepEqual(normalize(bare.content), content);
    }
  });

  it("沒有照片：和以前一樣是六個", async () => {
    const content = await lookOf([]);
    const choices = lookChoices(content, new Map());
    assert.deepEqual(choices, lookChoices(content));
    assert.ok(choices.every((choice) => !choice.photo));
    assert.ok(choices.length >= 6 && choices.length <= 7);
  });

  it("改動清單：照片的配色說得出名字，不會出現代號", async () => {
    const content = await lookOf([shot(1, "cover", DARK)]);
    const plain = normalize({ ...content, palette: PALETTE_IDS.find((id) => valid("food", content.look, id)) });
    const other = normalize({ ...content, palette: content.palette.replace(/-[0-9a-f]{6}-/, "-2266aa-") });
    for (const [a, b] of [[plain, content], [content, plain], [content, other]]) {
      const lines = describeChanges(a, b).flatMap((group) => group.lines);
      assert.equal(lines.length, 1);
      assert.doesNotMatch(lines[0], /undefined|p[ldsf]-/);
    }
  });

  it("說明只說真的發生的事", async () => {
    const shots = [shot(1, "cover", { ...DARK, b: 90, e: "999999999" })];
    const content = await lookOf(shots);
    const facts = lookFacts(content, mapOf(shots));
    assert.ok(isFrom(content.palette, facts));
    const { read: seenRows, led } = explain(facts, content);
    assert.ok(seenRows[0].text.includes("偏暗") && seenRows[0].text.includes("暖色調"));
    assert.ok(led.some((line) => line.includes("字不壓在照片上")));
    // 客戶自己換過配色：不再說「所以」。
    const changed = normalize({ ...content, palette: PALETTE_IDS.find((id) => valid("food", content.look, id)) });
    assert.deepEqual(explain(lookFacts(changed, mapOf(shots)), changed).led, []);
    const html = await donePage({ content, url: "http://x.sites.test/", owner: true, slug: "site-x", shots: mapOf(shots) }).text();
    assert.ok(html.includes("照片告訴我們的事"));
  });

  it("以前存的內容（沒有 Logo、沒有焦點、沒有照片的配色）照樣讀得進來，樣子不變", () => {
    const old = { template: "food", name: "店", hero: { headline: ["標題"] }, look: compose("food", "舊").look, palette: compose("food", "舊").palette, photos: { hero: `upload:${ID(1)}`, story: "", gallery: [] } };
    const content = normalize(old);
    assert.deepEqual([content.look, content.palette], [old.look, old.palette]);
    assert.deepEqual(content.photos, { hero: `upload:${ID(1)}`, story: "", gallery: [], logo: "", logoLook: "", focus: {}, shape: {}, picked: false });
    assert.ok(PHOTOS_PER_SITE >= 6 && AXIS_IDS.length === 11);
  });
});
