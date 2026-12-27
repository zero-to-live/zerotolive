import { SEEN_MAX, MORE_MAX } from "./limits.js";
import { fromLch, hueGap, toLch } from "./oklab.js";
import { paletteOf, photoCode, recast } from "./palettes.js";

// 從照片量到的東西 → 網站長什麼樣。
// 1. readMeasure()／readSeen()：瀏覽器量的數字（src/browser.js 的 measure()）一律當成不可信的資料，格式、範圍不對就整份丟掉。
// 2. lookFacts()：這幾張照片放在哪裡、各是什麼樣子 → 配色代號、每一軸的偏好（cues）、不可以選的（never）。給 look.js 的 compose() 用。
// 3. explain()：用白話告訴店家讀到了什麼、所以怎麼做（完成頁）。
// 量到的數字只會影響「從清單裡選哪一個」與三個通過格式檢查的顏色，永遠不會變成 HTML 或 CSS。

// 照片的形狀（寬x高）：上傳的照片記下最接近的那一個（內容的 photos.shape），網站上的框照著它開，商品才不會被切掉一半。
// 相鄰兩個差不到四分之一，所以照形狀開的框最多只會切掉一成多。
export const SHAPES = ["1x2", "9x16", "2x3", "3x4", "4x5", "1x1", "5x4", "4x3", "3x2", "16x9", "2x1", "5x2", "3x1", "7x2", "5x1", "7x1"];
export const ratioOf = (shape) => {
  const [width, height] = shape.split("x").map(Number);
  return width / height;
};
export const shapeOf = (ratio) => SHAPES.reduce((best, shape) => (Math.abs(Math.log(ratioOf(shape) / ratio)) < Math.abs(Math.log(ratioOf(best) / ratio)) ? shape : best));

export const FOCUS = ["tl", "t", "tr", "l", "c", "r", "bl", "b", "br"];

// 一張照片量到的東西（全部是整數，除了 c 與 e）：
//   c：主要的顏色，最多 6 個 [六位十六進位, 佔幾‰]，多的在前。　l 平均明暗　k 明暗對比　s 平均彩度　v 鮮豔的部分佔 %
//   w 冷暖（-100 冷、100 暖）　e 九格各有多雜（0–9，由左上到右下）　b 整張多雜　f 主角在九格的哪一格（0–8）
//   t 透明的部分佔 %　d 暗的部分佔 %　g 亮的部分佔 %　o Logo 有沒有自己的底（0／1）　r 寬高比 ×100（轉正之後）
const RANGES = { l: [0, 100], k: [0, 100], s: [0, 100], v: [0, 100], w: [-100, 100], b: [0, 100], f: [0, 8], t: [0, 100], d: [0, 100], g: [0, 100], o: [0, 1], r: [5, 2000] };
export function readMeasure(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = {};
  if (!Array.isArray(value.c) || value.c.length < 1 || value.c.length > 6) return null;
  out.c = [];
  for (const pair of value.c) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || !/^[0-9a-f]{6}$/.test(pair[0]) || !Number.isInteger(pair[1]) || pair[1] < 1 || pair[1] > 1000) return null;
    out.c.push([pair[0], pair[1]]);
  }
  for (const [key, [low, high]] of Object.entries(RANGES)) {
    if (!Number.isInteger(value[key]) || value[key] < low || value[key] > high) return null;
    out[key] = value[key];
  }
  if (typeof value.e !== "string" || !/^\d{9}$/.test(value.e)) return null;
  out.e = value.e;
  return out;
}
const parse = (raw) => {
  if (typeof raw !== "string" || !raw || raw.length > SEEN_MAX) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};
// 上傳一張的時候（完成頁）與資料庫裡存的：一份。
export const readOne = (raw) => readMeasure(parse(raw));
// 生成的表單：{ logo, cover, more: [...] }。哪一張的不對就只丟那一張。
export function readSeen(raw) {
  const value = parse(raw);
  const more = Array.isArray(value?.more) && value.more.length <= MORE_MAX ? value.more : [];
  return { logo: readMeasure(value?.logo), cover: readMeasure(value?.cover), more: more.map(readMeasure) };
}

// Logo 要怎麼放才看得清楚（存在內容的 photos.logoLook）：<什麼樣的字>-<形狀>。
// - dark：深的字（或有顏色的字）配透明底，要放在淺色上；light：淺的字配透明底，要放在深色上；
//   solid：自己有底，放哪裡都可以；any：有透明、但不知道深淺（瀏覽器沒有量），墊一塊中間調的底，深淺都看得到。
// - wide：橫的長條（通常店名就在 Logo 裡）；mark：方的或直的，旁邊再寫店名。
export const LOGO_LOOKS = ["dark", "light", "solid", "any"].flatMap((tone) => [`${tone}-wide`, `${tone}-mark`]);
export function logoLook(shot) {
  const { seen, alpha } = shot;
  const shape = (seen ? seen.r / 100 : shot.width / shot.height) >= 1.9 ? "wide" : "mark";
  if (!seen) return `${alpha ? "any" : "solid"}-${shape}`;
  if (seen.t < 3) return `solid-${shape}`;
  return `${seen.g >= 40 && seen.g > seen.d ? "light" : "dark"}-${shape}`;
}

// 哪一張放哪裡。shots：[{ id, role: "logo"|"cover"|"more", width, height, turned, seen, vision }]，順序是客戶選的順序。
// - 封面就是封面。沒有給封面：餐飲與服務業從其他照片裡挑最撐得住大畫面的那一張；個人作品不挑（作品都留在作品區）。
// - 其他的放相簿；有三張以上時，最不雜亂的那一張放在故事旁邊。不會放到某個品項上：我們不知道照片拍的是哪一項。
export const aspect = (shot) => (shot.seen ? shot.seen.r / 100 : shot.turned ? shot.height / shot.width : shot.width / shot.height);
export function placePictures(shots, template) {
  const logo = shots.find((shot) => shot.role === "logo") ?? null;
  let hero = shots.find((shot) => shot.role === "cover") ?? null;
  let picked = false;
  let rest = shots.filter((shot) => shot.role === "more");
  if (!hero && template !== "portfolio" && rest.length) {
    const fit = (shot) => {
      const ratio = aspect(shot);
      return Math.min(1, Math.max(shot.width, shot.height) / 1500) * 2 - (ratio > 2.2 || ratio < 0.55 ? 1 : 0) - (shot.seen ? shot.seen.b / 100 : 0.5) - (shot.vision?.text || shot.vision?.type === "菜單" ? 2 : 0);
    };
    hero = rest.reduce((best, shot) => (fit(shot) > fit(best) + 0.001 ? shot : best));
    rest = rest.filter((shot) => shot !== hero);
    picked = true;
  }
  let story = null;
  if (template !== "portfolio" && rest.length >= 3) {
    const calm = (shot) => (shot.seen ? shot.seen.b : 60) + (shot.vision?.text ? 100 : 0);
    story = rest.reduce((best, shot) => (calm(shot) < calm(best) ? shot : best));
    rest = rest.filter((shot) => shot !== story);
  }
  const ref = (shot) => (shot ? `upload:${shot.id}` : "");
  const focus = Object.fromEntries([hero, story, ...rest].filter((shot) => shot?.seen && shot.seen.f !== 4).map((shot) => [shot.id, FOCUS[shot.seen.f]]));
  const shape = Object.fromEntries([hero, story, ...rest, logo].filter(Boolean).map((shot) => [shot.id, shapeOf(aspect(shot))]));
  return { hero: ref(hero), story: ref(story), gallery: rest.map(ref), logo: ref(logo), logoLook: logo ? logoLook(logo) : "", focus, shape, picked };
}

// ---------- 顏色 ----------

// 一張照片的顏色，照色相分成幾個「家族」（相差 38 度以內算同一家），挑出最能代表這張照片的那一家。
// warm：整張照片的冷暖（-100–100）；明顯偏暖（偏冷）的照片，同一邊的顏色加分，主色才會和看到的氣氛一樣。
// 太暗的顏色色相不準，份量打折；佔不到 1.2% 的當作雜訊（很鮮豔的小招牌通常也有 2% 以上）。
const isWarm = (h) => h < 115 || h >= 350;
function families(colors, warm = 0) {
  const list = [];
  for (const [hex, share] of colors) {
    const lch = toLch(`#${hex}`);
    if (lch.c < 0.03 || share < (lch.c > 0.13 ? 8 : 25)) continue;
    const sure = Math.min(1, Math.max(0.1, (lch.l - 0.16) / 0.22)) * (lch.l > 0.9 ? 0.6 : 1);
    const fits = Math.abs(warm) >= 12 && isWarm(lch.h) === warm > 0 ? 1.7 : 1;
    const score = (lch.c - 0.012) * Math.sqrt(share / 1000) * sure * fits;
    const home = list.find((family) => hueGap(family.h, lch.h) < 38);
    if (!home) list.push({ hex: `#${hex}`, ...lch, score, best: score, share });
    else {
      home.score += score;
      home.share += share;
      if (score > home.best) Object.assign(home, { hex: `#${hex}`, ...lch, best: score });
    }
  }
  return list.sort((a, b) => b.score - a.score);
}
// 整張照片的底色調：每個顏色照面積平均。
function tone(colors) {
  let [l, a, b, total] = [0, 0, 0, 0];
  for (const [hex, share] of colors) {
    const lch = toLch(`#${hex}`);
    l += lch.l * share;
    a += lch.c * Math.cos((lch.h * Math.PI) / 180) * share;
    b += lch.c * Math.sin((lch.h * Math.PI) / 180) * share;
    total += share;
  }
  return fromLch(Math.min(0.75, Math.max(0.35, l / total)), Math.hypot(a, b) / total, ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360);
}

// ---------- 這些照片想要什麼樣的網站 ----------

const upload = (ref) => (typeof ref === "string" && ref.startsWith("upload:") ? ref.slice(7) : "");

// 同一組顏色的每一種深淺，原本的那一種在最前面。沒有顏色的（黑白灰）只有淺色與深色，鮮豔的配不出來。
export function codesOf(code) {
  if (!code) return [];
  const letters = toLch(`#${code.slice(3, 9)}`).c >= 0.028 ? ["l", "d", "s", "f"] : ["l", "d"];
  return [code, ...letters.filter((letter) => letter !== code[1]).map((letter) => recast(code, letter))];
}

// 現在的配色是不是照這些照片配的（深淺換過也算）。
export const isFrom = (palette, facts) => Boolean(facts?.code) && facts.codes.includes(palette);

// content：已經放好照片的內容（photos）。shots：Map(照片代號 → { seen, width, height, turned })。
// 回傳 null（沒有自己的照片），或：
// { seed（同樣的照片永遠一樣的字串）, code（配色代號，沒有量到就是空的）, codes（同一組顏色的其他深淺）, cues（[{ weight, 軸: [選項] }]）,
//   never（{ 軸: [選項] }）, main（封面量到的）, logo（Logo 量到的）, traits（讀到什麼）, accentFrom（主色是從哪裡來的）, lead（主色在照片裡的原色）, tight（因為什麼不能用某些排法） }
export function lookFacts(content, shots) {
  const { photos } = content;
  const hero = shots.get(upload(photos.hero));
  const logo = shots.get(upload(photos.logo));
  const others = [photos.story, ...photos.gallery].map((ref) => shots.get(upload(ref))).filter(Boolean);
  if (!hero && !logo && !others.length) return null;
  const cues = [];
  const never = {};
  const ban = (axis, ...ids) => (never[axis] = [...new Set([...(never[axis] ?? []), ...ids])]);
  const traits = [];
  const tight = [];

  // 決定顏色與氣氛的那一張：封面；沒有封面就用第一張量得到的。
  const main = hero?.seen ?? others.find((shot) => shot.seen)?.seen ?? null;
  const mark = logo?.seen ?? null;
  let code = "";
  let accentFrom = "";
  let lead = "";
  if (main || mark) {
    const all = main ? families(main.c, main.w) : [];
    const extra = families(others.flatMap((shot) => (shot.seen && shot.seen !== main ? shot.seen.c.map(([hex, share]) => [hex, Math.ceil(share / 2)]) : [])));
    const own = mark ? families(mark.c).filter((family) => family.c >= 0.05) : [];
    const [first] = own.length ? own : all.length ? all : extra;
    accentFrom = !first ? "" : own.length ? "logo" : "photo";
    if (accentFrom === "photo") lead = first.hex.slice(1);
    const base = tone((main ?? mark).c);
    const second = first && [...own, ...all, ...extra].find((family) => hueGap(family.h, first.h) >= 38 && family.score >= first.score * 0.12);
    const accent = first?.hex ?? base;
    // 深淺：暗的照片配深色；鮮豔的配鮮豔；其餘淺色。黑白照片只看深淺。
    const loud = first && first.c >= (accentFrom === "logo" ? 0.09 : 0.115);
    let letter = "l";
    if (main ? main.l < 43 || (main.d >= 68 && main.l < 50) : mark.o === 1 && mark.l < 40) letter = "d";
    else if (loud && main && accentFrom === "photo" && first.share >= 330 && first.c >= 0.12) letter = "f";
    else if (loud && (accentFrom === "logo" ? first.c >= (mark.o === 1 ? 0.09 : 0.14) && !(main && main.s < 14 && main.l > 74) : first.share >= 45 || main.v >= 8)) letter = "s";
    // 沒有顏色的照片：主色用底色調，配出來就是黑白灰。
    code = photoCode(letter, accent, base, (second ?? first)?.hex ?? base);

    if (main) {
      const warm = main.w > 25 && main.s >= 5;
      const cool = main.w < -15 && main.s >= 4;
      const grey = main.s <= 4;
      const shade = letter === "d" ? "dark" : main.l >= 68 ? "bright" : "mid";
      // 整張的冷暖和主色對不上（暖燈下的藍色杯子）就不說冷暖，免得和旁邊的色票打架。
      const agrees = accentFrom !== "photo" || isWarm(first.h) === warm;
      traits.push({ dark: "偏暗", bright: "明亮", mid: "明暗適中" }[shade]);
      if (grey) traits.push("幾乎沒有顏色");
      else if (warm || cool) traits.push(...(agrees ? [warm ? "暖色調" : "冷色調"] : []));
      else if (accentFrom !== "photo" || first.c < 0.06) traits.push("顏色中性");
      if (main.v >= 8 || main.s >= 40) traits.push("顏色鮮豔");
      else if (!grey && main.s <= 14) traits.push("顏色素雅");
      if (shade === "dark") cues.push({ weight: 2, hero: ["full", "ledge", "overlap", "split"] }, { weight: 3, type: warm ? ["song", "edit", "brush"] : ["gothic", "edit", "song"], detail: ["hair", "block"], items: ["ledger", "bigtype"], rhythm: ["flat", "tale"], features: ["bubbles", "lines"], story: ["photo", "bleed"], order: ["d", "c"] });
      else if (letter === "s" || letter === "f") cues.push({ weight: 3, hero: ["poster", "round"], type: ["round", "gothic"], detail: ["sticker", "soft"], items: ["tiles", "cards"], photo: ["tilt", "plain"], rhythm: ["menu", "note", "tale"], features: ["cells", "strip", "memo"], story: ["photo", "bleed"], contact: ["card", "stub"] }, { weight: 1.5, hero: ["split", "ledge"], type: ["song"], detail: ["block", "tape"] });
      else if (shade === "bright" && main.s <= 20) cues.push({ weight: 3, hero: ["masthead", "card", "split", "overlap"], type: ["thin", "kai"], detail: ["hair", "soft"], items: ["rows", "cards"], photo: ["arch", "plain"], rhythm: ["flat", "tale"], features: ["strip", "memo"], story: ["letter", "side"], contact: ["duo", "card"] }, { weight: 1.5, type: ["brush", "edit"], items: ["ledger"] });
      else if (grey) cues.push({ weight: 3, hero: ["name", "split", "overlap", "masthead"], type: ["gothic", "edit"], detail: ["block", "hair"], items: ["bigtype"], photo: ["plain", "frame"], rhythm: ["dusk"], features: ["cells", "lines", "strip"], story: ["bleed", "photo"], contact: ["table"] });
      else if (warm) cues.push({ weight: 1.5, hero: ["vertical"] }, { weight: 3, hero: ["vertical", "split"], type: ["mincho", "kai", "brush"], detail: ["seal", "hair", "tape"], items: ["plaques", "ledger"], photo: ["frame", "plain", "arch"], rhythm: ["menu", "tale"], features: ["columns", "lines"], story: ["side", "letter"], contact: ["duo", "stub"] });
      else cues.push({ weight: 3, hero: ["split", "overlap", "masthead"], type: ["edit", "gothic", "brush"], detail: ["hair", "block"], items: ["rows", "sheet", "ledger"], photo: ["cut", "plain"], rhythm: ["menu", "dusk"], features: ["memo", "cells"], story: ["bleed", "photo"], contact: ["stub", "table"] });
      // 整頁都是照片的主色時，開頭也要是那個顏色，不要另外疊一塊深色。
      if (letter === "f") cues.push({ weight: -4, hero: ["poster"] });
    }
    if (mark && accentFrom === "logo") {
      // Logo 的個性：自己有一塊底的（招牌、印章那種）→ 方正、分量重；很鮮豔 → 圓的、粗的；沉穩的字 → 襯線字。
      if (mark.o === 1 && mark.r >= 60 && mark.r <= 160) cues.push({ weight: 3, hero: ["masthead", "card", "ledge", "poster"], type: ["gothic", "edit"], detail: ["block"], items: ["bigtype", "sheet", "tiles"], photo: ["plain", "cut"], rhythm: ["dusk", "menu"], contact: ["table", "stub"] });
      else if (first.c >= 0.16) cues.push({ weight: 1.5, type: ["round", "gothic"], detail: ["sticker", "soft", "block"] });
      else cues.push({ weight: 1.5, type: ["edit", "song", "kai", "brush"], detail: ["hair", "seal"] });
    }
    // 顏色是照著這些照片配的，照片就不要再染成別的顏色。
    ban("photo", "duo");
  }

  if (hero) {
    const long = Math.max(hero.width, hero.height);
    const ratio = aspect(hero);
    const wide = ratio >= 1 ? long : long * ratio;
    // 解析度不夠的照片不放大（下面的數字是桌機畫面上那個位置大約多寬）。
    if (wide < 1100) ban("hero", "full", "ledge");
    if (long < 1100) tight.push("small");
    if (wide < 850) ban("hero", "masthead", "card", "sheet");
    if (wide < 600) ban("hero", "split", "overlap", "vertical");
    if (ratio < 0.9) {
      // 直的照片放進橫的框會切掉一大半。
      ban("hero", "full", "ledge", "masthead", "card", "sheet");
      cues.push({ weight: 3, hero: ["split", "vertical", "overlap"], ...(hero.seen && hero.seen.s <= 4 ? {} : { photo: ["arch"] }) });
      traits.push("直的");
    } else if (ratio > 1.25) {
      if (code[1] !== "s" && code[1] !== "f") cues.push({ weight: 1.5, hero: ["full", "ledge", "masthead", "card"] });
      ban("hero", "name", "plate");
      // 很長的橫幅：只放進橫的框，不放滿版（滿版會把兩邊都切掉）。解析度太低時橫的框也不能用，才留著 overlap。
      if (ratio > 2.2) ban("hero", "full", ...(wide >= 850 ? ["overlap"] : []));
      if (ratio < 1.4) ban("hero", "ledge");
      ban("hero", "vertical");
      if (ratio > 1.75) ban("hero", "split", "round", "poster");
      traits.push("橫的");
    } else {
      ban("hero", "ledge", "masthead", "card", "sheet");
      cues.push({ weight: 1.5, hero: ["poster", "round", "split", "overlap"] });
    }
    if (hero.seen) {
      const { b, e } = hero.seen;
      // 字壓在照片的左下（滿版）與左邊：那幾格要夠乾淨。
      const under = [3, 6, 7].reduce((sum, at) => sum + Number(e[at]), 0) / 3;
      if (b >= 78 || under >= 7) {
        ban("hero", "full", "overlap");
        traits.push("畫面很滿");
        tight.push("busy");
      } else if (b <= 45) {
        cues.push({ weight: 2, hero: ["full", "overlap"] });
        traits.push("有留白");
      }
    }
    if (hero.vision?.text || hero.vision?.type === "菜單") ban("hero", "full", "overlap");
    // 有封面照片，就不要選把照片縮得很小的排法；黑白照片例外，配很大的字反而好看。
    if (wide >= 600) cues.push({ weight: -2, hero: hero.seen && hero.seen.s <= 4 ? ["plate", "sheet"] : ["name", "plate", "sheet"] });
  }
  if (photos.gallery.length >= 3) cues.push({ weight: 2, gallery: ["mosaic", "stagger"] });
  // 照片一多，品項就不用再搶戲。
  if (hero?.vision?.mood && Object.hasOwn(MOOD_CUES, hero.vision.mood)) cues.push({ weight: 1.5, ...MOOD_CUES[hero.vision.mood] });

  const seed = [...(main ? [main] : []), ...(mark ? [mark] : [])].map((seen) => `${seen.c.map(([hex]) => hex).join("")}${seen.e}`).join("｜");
  return { seed, code, codes: codesOf(code), cues, never, main, mark, traits, accentFrom, lead, tight };
}

// 看圖的 AI 說的氣氛（src/vision.js 的 MOODS）→ 偏好。
export const MOOD_CUES = {
  明亮: { type: ["thin", "kai"], detail: ["soft", "hair"] },
  昏暗: { type: ["song", "brush"], detail: ["hair"] },
  熱鬧: { type: ["round", "gothic"], detail: ["sticker", "tape"], items: ["tiles"] },
  安靜: { type: ["mincho", "kai", "thin"], detail: ["hair", "seal"], items: ["rows", "ledger"] },
  復古: { type: ["brush", "mincho", "song"], detail: ["seal", "tape"], photo: ["frame"] },
  俐落: { type: ["gothic", "edit"], detail: ["block", "hair"], photo: ["cut", "plain"] },
};

// ---------- 告訴店家讀到什麼 ----------

const HUES = [[20, "玫瑰紅"], [42, "紅色"], [66, "橘棕色"], [84, "琥珀色"], [112, "黃色"], [135, "黃綠色"], [165, "綠色"], [205, "青綠色"], [240, "水藍色"], [275, "藍色"], [310, "紫色"], [345, "粉紫色"], [361, "玫瑰紅"]];
export function colorName(hex) {
  const { l, c, h } = toLch(hex);
  if (c < 0.028) return l < 0.3 ? "黑色" : l > 0.88 ? "白色" : "灰色";
  if (h >= 42 && h < 84 && l < 0.52) return "咖啡色";
  if (h >= 42 && h < 95 && l > 0.7 && c < 0.08) return "米色";
  const name = HUES.find(([top]) => h < top)[1];
  if (h >= 205 && h < 275 && l < 0.5) return "深藍色";
  return l < 0.42 ? `深${name}` : c < 0.06 ? `灰${name}` : name;
}

const KIND_WORDS = { l: "淺色的底", d: "深色的底", s: "帶顏色的底", f: "整片的主色" };
const OVER_PHOTO = ["full", "overlap"];

// facts：lookFacts() 的結果。content：現在公開的內容。回傳 { read, led }，字都是我們自己寫的，只說真的發生的事：
// - read：[{ title, text, colors: [六位十六進位] }]，讀到什麼。
// - led：[字]，所以網站怎麼做。現在的配色不是照這些照片來的（客戶自己換過、照片是後來才放的）就不說，回傳空的。
export function explain(facts, content) {
  const read = [];
  if (facts.main) read.push({ title: content.photos.hero.startsWith("upload:") ? "封面照片" : "照片", text: facts.traits.join("、"), colors: [...new Set([...(facts.lead ? [facts.lead] : []), ...facts.main.c.map(([hex]) => hex)])].slice(0, 5) });
  if (facts.mark) read.push({ title: "Logo", text: [...new Set(facts.mark.c.slice(0, 3).map(([hex]) => colorName(`#${hex}`)))].join("、"), colors: facts.mark.c.slice(0, 3).map(([hex]) => hex) });
  if (!isFrom(content.palette, facts)) return { read, led: [] };
  const { brand, surfaces } = paletteOf(content.palette);
  read.push({ title: "所以網站用", text: "調整到看得清楚的顏色", colors: [...new Set([surfaces.bg.bg, surfaces.bg.btn, surfaces.band.bg, surfaces.inv.bg])].map((color) => color.slice(1)) });
  const led = [];
  const letter = content.palette[1];
  // 說的是網站上真的用的那個顏色（照片的顏色調整到看得清楚之後），不是照片裡的原色。
  const accent = colorName(letter === "f" || surfaces.bg.btn === surfaces.bg.ink ? brand : surfaces.bg.btn);
  const why = letter === "d" && facts.main?.l < 50 ? "照片偏暗，所以用" : letter === "l" && facts.main?.l >= 68 ? "照片明亮，所以用" : (letter === "s" || letter === "f") && facts.code[1] === letter ? "顏色鮮豔，所以用" : "用";
  led.push(facts.accentFrom ? `${why}${KIND_WORDS[letter]}，主色是${facts.accentFrom === "logo" ? " Logo 的" : "照片裡的"}${accent}` : `${why}${KIND_WORDS[letter]}，沒有另外加顏色`);
  const { hero } = content.look;
  if (content.photos.hero.startsWith("upload:")) {
    if (content.photos.picked) led.push("你沒有指定封面，所以從你放的照片裡，挑了這張最適合放大的");
    if (facts.tight.includes("busy") && !OVER_PHOTO.includes(hero)) led.push("封面的畫面很滿，所以字不壓在照片上");
    else if (facts.traits.includes("直的") && ["split", "vertical", "overlap", "poster"].includes(hero) && ratioOf(content.photos.shape[content.photos.hero.slice(7)] ?? "1x2") >= 0.66) led.push("封面是直的，所以用不會切掉太多的排法");
    else if (OVER_PHOTO.includes(hero) && facts.traits.includes("有留白")) led.push("封面有留白，所以字可以放在照片上");
    if (facts.tight.includes("small") && !["full", "ledge"].includes(hero)) led.push("封面的尺寸不大，所以沒有放到滿版");
  }
  if (facts.main?.l < 24) led.push("這張照片很暗，放大後細節看不太清楚；換一張亮一點的，效果會更好");
  return { read, led };
}
