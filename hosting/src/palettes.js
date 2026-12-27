import { clamp, fromLch, hueGap, toLch } from "./oklab.js";

// 配色：一組配色只寫幾個「種子」顏色，其餘（次要的字、線、卡片、按鈕）用算的，
// 而且算的時候就保證對比夠（WCAG：內文 4.5 以上），所以新增配色不用一個一個手調。
//
// 一個網站有五種「底」（surface），每一區用其中一種；區塊的樣式只用下面這一組變數，不管自己在哪一種底上：
//   --bg 底色　--ink 字　--muted 次要的字　--line 線　--mark 強調色的字　--btn／--on-btn 按鈕
//   --card／--on-card／--card-muted／--card-mark／--card-line 浮在底上的卡片
// 五種底：bg（一般）、band（換一個色調的那一區）、inv（反過來：淺色配色是深的，深色配色是紙白）、
// accent（整塊強調色）、scrim（壓在照片上的那一層，永遠是深的）。
//
// 加一個配色：在 SEEDS 加一列（名稱不可以重複，也不要改舊的名稱——存起來的內容用名稱指它）：
//   label 給客戶看的名稱、kind（light 淺色／dark 深色／sat 鮮豔）、bg／ink 底與字、accent／onAccent 強調色與它上面的字、
//   band／bandInk、inv／invInk；mark（選填）：強調色當字用時太淡，就指定另一個顏色。
//   brand／on 是分頁小圖示與 theme-color 用的兩個顏色。
// 然後跑 tests/look.test.js：每一種底的每一組字／底都會算對比。

const SEEDS = {
  // 淺色
  washi: { label: "紙白配朱紅", kind: "light", bg: "#f5f1e8", ink: "#23201b", accent: "#b3261e", onAccent: "#fbf7ee", band: "#e9e2d2", bandInk: "#23201b", inv: "#2a2520", invInk: "#f5f1e8", card: "#fbf8f1", brand: "#b3261e", on: "#fbf7ee" },
  aizome: { label: "藍染", kind: "light", bg: "#eef0f0", ink: "#14263d", accent: "#a8322a", onAccent: "#f6f1ea", band: "#dde3e8", bandInk: "#14263d", inv: "#1b2f4b", invInk: "#eef1f3", card: "#f9fafa", brand: "#1b2f4b", on: "#f1f3f4" },
  matcha: { label: "抹茶", kind: "light", bg: "#f2f2e4", ink: "#262f1d", accent: "#a4401c", onAccent: "#f8f3e6", band: "#e2e5cc", bandInk: "#262f1d", inv: "#33422a", invInk: "#eff1df", card: "#fafaf0", brand: "#3a4a2a", on: "#f3f4e6" },
  sage: { label: "鼠尾草綠", kind: "light", bg: "#f6f5ef", ink: "#2c372d", accent: "#4f6a4c", onAccent: "#f6f5ef", band: "#dfe5d6", bandInk: "#2c372d", inv: "#2f3d30", invInk: "#f1f3ea", card: "#fdfdf9", brand: "#5d7358", on: "#f6f5ef" },
  mist: { label: "霧藍", kind: "light", bg: "#f3f5f7", ink: "#22303a", accent: "#3c6582", onAccent: "#f3f5f7", band: "#d8e3ea", bandInk: "#22303a", inv: "#24353f", invInk: "#eef3f6", card: "#ffffff", brand: "#446a85", on: "#f3f5f7" },
  lilac: { label: "淡紫", kind: "light", bg: "#f6f3f7", ink: "#32263a", accent: "#765490", onAccent: "#f9f5fb", band: "#e3d9ea", bandInk: "#32263a", inv: "#3a2b45", invInk: "#f4eef7", card: "#fffdff", brand: "#7a5a93", on: "#f6f3f7" },
  klein: { label: "白底配寶藍", kind: "light", bg: "#ffffff", ink: "#0a0a0a", accent: "#1437ff", onAccent: "#ffffff", band: "#f0f0f2", bandInk: "#0a0a0a", inv: "#0a0a0a", invInk: "#ffffff", card: "#f6f6f8", brand: "#1437ff", on: "#ffffff" },
  vermilion: { label: "米白配朱紅", kind: "light", bg: "#f7f5f0", ink: "#121110", accent: "#e8371d", onAccent: "#fffaf3", band: "#ebe8e0", bandInk: "#121110", inv: "#161514", invInk: "#f7f5f0", card: "#fffefb", brand: "#e8371d", on: "#f7f5f0" },
  signal: { label: "黑配警示黃", kind: "light", bg: "#ecebe4", ink: "#111111", accent: "#ffd400", onAccent: "#111111", mark: "#111111", band: "#f7f6f1", bandInk: "#111111", inv: "#111111", invInk: "#f7f6f1", card: "#f7f6f1", brand: "#111111", on: "#ffd400" },
  brick: { label: "磚橘", kind: "light", bg: "#eae3da", ink: "#2a1612", accent: "#ff7a4d", onAccent: "#2a1612", band: "#f8f3ec", bandInk: "#2a1612", inv: "#2a1612", invInk: "#f8f3ec", card: "#f8f3ec", brand: "#2a1612", on: "#ff7a4d" },
  kraft: { label: "牛皮紙配墨綠", kind: "light", bg: "#e4d6bc", ink: "#231d15", accent: "#1c4a3a", onAccent: "#f3ead8", band: "#d8c7a7", bandInk: "#231d15", inv: "#1c4a3a", invInk: "#f3ead8", card: "#efe4cf", brand: "#1c4a3a", on: "#f3ead8" },
  sakura: { label: "櫻花粉", kind: "light", bg: "#fbf1f0", ink: "#3a1f28", accent: "#c8415f", onAccent: "#fff7f6", band: "#f6dcdf", bandInk: "#3a1f28", inv: "#57293a", invInk: "#fbf1f0", card: "#fffaf9", brand: "#c8415f", on: "#fff7f6" },
  // 深色
  ember: { label: "炭黑配琥珀", kind: "dark", bg: "#14110e", ink: "#f3eadb", accent: "#f0a737", onAccent: "#1a1208", band: "#1f1a15", bandInk: "#f3eadb", inv: "#f3eadb", invInk: "#1a1510", card: "#262019", brand: "#14110e", on: "#f0a737" },
  wine: { label: "酒紅", kind: "dark", bg: "#1f0d14", ink: "#f7e8e3", accent: "#f4a08c", onAccent: "#2a0d12", band: "#2b131d", bandInk: "#f7e8e3", inv: "#f7e8e3", invInk: "#2a0f17", card: "#351a25", brand: "#2a0f17", on: "#f4a08c" },
  pine: { label: "墨綠", kind: "dark", bg: "#0e1c18", ink: "#e9efe6", accent: "#e6c86e", onAccent: "#16200f", band: "#152820", bandInk: "#e9efe6", inv: "#eaeede", invInk: "#10201a", card: "#1c3229", brand: "#0e1c18", on: "#e6c86e" },
  noir: { label: "黑底", kind: "dark", bg: "#0c0c0c", ink: "#f4f3ef", accent: "#ff5a36", onAccent: "#0c0c0c", band: "#1a1a19", bandInk: "#f4f3ef", inv: "#f4f3ef", invInk: "#0c0c0c", card: "#232322", brand: "#0c0c0c", on: "#ff5a36" },
  midnight: { label: "深夜藍", kind: "dark", bg: "#131a2a", ink: "#efe7d6", accent: "#e0b04a", onAccent: "#1b1d24", band: "#1a2338", bandInk: "#efe7d6", inv: "#f4efe3", invInk: "#1b1d24", card: "#232e47", brand: "#131a2a", on: "#e0b04a" },
  moss: { label: "深苔綠", kind: "dark", bg: "#1a231e", ink: "#ece8d9", accent: "#e3a27c", onAccent: "#1c211d", band: "#222d27", bandInk: "#ece8d9", inv: "#f3efe2", invInk: "#1c211d", card: "#2b3831", brand: "#1a231e", on: "#e3a27c" },
  bordeaux: { label: "酒紅牆", kind: "dark", bg: "#2a1418", ink: "#f3e7dc", accent: "#e7c27a", onAccent: "#27171a", band: "#351a1f", bandInk: "#f3e7dc", inv: "#f5eee2", invInk: "#27171a", card: "#412228", brand: "#2a1418", on: "#e7c27a" },
  // 鮮豔
  tomato: { label: "番茄紅", kind: "sat", bg: "#fff3dc", ink: "#241a12", accent: "#e2412b", onAccent: "#fff3dc", band: "#ffc83d", bandInk: "#241a12", inv: "#2346d6", invInk: "#fff3dc", card: "#fffaf0", brand: "#e2412b", on: "#fff3dc" },
  lemon: { label: "檸檬黃", kind: "sat", bg: "#fffaf0", ink: "#1b1a3a", accent: "#ffd23f", onAccent: "#1b1a3a", mark: "#2a3bd9", band: "#bfe7d2", bandInk: "#1b1a3a", inv: "#2a3bd9", invInk: "#fffaf0", card: "#ffffff", brand: "#ffd23f", on: "#1b1a3a" },
  mint: { label: "薄荷綠", kind: "sat", bg: "#fff6e4", ink: "#20241f", accent: "#12805f", onAccent: "#fff6e4", band: "#ffb9c8", bandInk: "#2b1420", inv: "#2b1420", invInk: "#fff6e4", card: "#fffbf2", brand: "#12805f", on: "#fff6e4" },
  blueprint: { label: "藍圖", kind: "sat", bg: "#0d2f73", ink: "#f1f5ff", accent: "#ffd84a", onAccent: "#0b204e", band: "#123c8c", bandInk: "#f1f5ff", inv: "#f1f5ff", invInk: "#0b204e", card: "#1a48a3", brand: "#123c8c", on: "#ffd84a" },
  cobalt: { label: "鈷藍配橘", kind: "sat", bg: "#2440d8", ink: "#fdf6e3", accent: "#ff8a4c", onAccent: "#1a1208", band: "#1c34b8", bandInk: "#fdf6e3", inv: "#fdf6e3", invInk: "#16226e", card: "#3350e6", brand: "#2440d8", on: "#fdf6e3" },
  mango: { label: "芒果黃", kind: "sat", bg: "#ffb627", ink: "#231a05", accent: "#231a05", onAccent: "#ffb627", band: "#ffd071", bandInk: "#231a05", inv: "#231a05", invInk: "#ffc44d", card: "#ffcb5c", brand: "#ffb627", on: "#231a05" },
};

// ---------- 顏色的計算 ----------
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hex = (parts) => `#${parts.map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("")}`;
// a 佔 amount、b 佔其餘。
export const mix = (a, b, amount) => hex(rgb(a).map((value, index) => value * amount + rgb(b)[index] * (1 - amount)));
export const luminance = (color) => {
  const [r, g, b] = rgb(color).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// 把 color 往 toward（通常是那個底上的字色）推，推到和 on 的對比至少 ratio；還不夠就往黑或白推。
function ensure(color, on, ratio, toward) {
  // 往哪邊推：toward 比底深就往黑，比底淺就往白（看的是字本來在底的哪一邊，不是底本身深不深）。
  const end = luminance(toward) <= luminance(on) ? "#000000" : "#ffffff";
  for (const target of [toward, end, end === "#000000" ? "#ffffff" : "#000000"]) {
    for (let step = 0; step <= 20; step += 1) {
      const candidate = mix(target, color, step / 20);
      if (contrast(candidate, on) >= ratio) return candidate;
    }
  }
  // 走到這裡的底是中間調的灰，黑白都差一點點：用比較清楚的那一個（一定有 4.5 以上）。
  return contrast("#000000", on) >= contrast("#ffffff", on) ? "#000000" : "#ffffff";
}

// 一種底的整組變數。card：浮在這個底上的卡片的顏色。
function surface({ bg, ink, accent, onAccent, mark, card, cardInk }) {
  const text = ensure(ink, bg, 4.6, ink);
  const onCard = ensure(cardInk ?? ink, card, 4.6, cardInk ?? ink);
  // 強調色和底分得開就拿來當按鈕，不然按鈕用字的顏色。
  const loud = contrast(accent, bg) >= 1.8;
  return {
    bg,
    ink: text,
    muted: ensure(mix(text, bg, 0.62), bg, 4.6, text),
    line: mix(text, bg, 0.2),
    mark: ensure(mark ?? accent, bg, 4.6, text),
    btn: loud ? accent : text,
    "on-btn": loud ? ensure(onAccent, accent, 4.6, onAccent) : bg,
    card,
    "on-card": onCard,
    "card-muted": ensure(mix(onCard, card, 0.62), card, 4.6, onCard),
    "card-mark": ensure(mark ?? accent, card, 4.6, onCard),
    "card-line": mix(onCard, card, 0.2),
  };
}

// 強調色要當底（按鈕、整塊強調色的那一區），上面的字要看得清楚：不夠的話把強調色自己調深（或調淺）一點點，字的顏色不變。
function fill(accent, onAccent) {
  const end = luminance(onAccent) > luminance(accent) ? "#000000" : "#ffffff";
  for (let step = 0; step <= 16; step += 1) {
    const candidate = mix(end, accent, step / 40);
    if (contrast(onAccent, candidate) >= 4.6) return candidate;
  }
  return accent;
}

function build(seed) {
  const { bg, ink, onAccent, band, bandInk, inv, invInk } = seed;
  const accent = fill(seed.accent, onAccent);
  const mark = seed.mark ?? seed.accent;
  const dark = luminance(bg) < 0.2;
  // 壓在照片上的那一層永遠是深的：深色配色用自己的底，其他用最深的那個顏色。
  const pool = [bg, inv, ink, invInk];
  const scrim = dark ? bg : pool.reduce((a, b) => (luminance(a) <= luminance(b) ? a : b));
  const scrimInk = pool.reduce((a, b) => (luminance(a) >= luminance(b) ? a : b));
  return {
    label: seed.label,
    kind: seed.kind,
    brand: seed.brand,
    on: seed.on,
    surfaces: {
      bg: surface({ bg, ink, accent, onAccent, mark, card: seed.card }),
      band: surface({ bg: band, ink: bandInk, accent, onAccent, mark, card: luminance(band) < 0.2 ? seed.card : bg, cardInk: luminance(band) < 0.2 ? ink : ink }),
      inv: surface({ bg: inv, ink: invInk, accent, onAccent, card: bg, cardInk: ink }),
      accent: surface({ bg: accent, ink: onAccent, accent: onAccent, onAccent: accent, card: bg, cardInk: ink }),
      scrim: surface({ bg: scrim, ink: scrimInk, accent, onAccent, card: bg, cardInk: ink }),
    },
  };
}

export const PALETTES = Object.fromEntries(Object.entries(SEEDS).map(([name, seed]) => [name, build(seed)]));
export const PALETTE_IDS = Object.keys(PALETTES);
export const SURFACES = ["bg", "band", "inv", "accent", "scrim"];
export const THEME = Object.fromEntries(Object.entries(PALETTES).map(([name, { brand, on }]) => [name, { brand, on }]));
// ---------- 照照片配的顏色 ----------
// 除了上面固定的配色，還有一種是從客戶的照片算出來的。內容裡只存一個代號，其餘的顏色每次用同一套算法算（所以不會存到壞的顏色）：
//   p<種類>-<主色>-<底色調>-<第二色>，例如 pd-c98a3e-6b5a4a-3f5a46
// - 種類：l 淺色、d 深色、s 鮮豔（紙白的底配大塊的主色）、f 鮮豔（整頁都是主色）。
// - 三個顏色都是照片裡量到的（六個十六進位字元），不是最後畫出來的顏色：深淺與彩度會調到好看、看得清楚的範圍，只留色相的關係。
// 任何三個顏色都算得出一組對比夠的配色（tests/photo-look.test.js 用上千組亂數與極端值檢查），所以代號只要格式對就可以用。
const PHOTO_CODE = /^p([ldsf])-([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})$/;
const PHOTO_KIND = { l: "light", d: "dark", s: "sat", f: "sat" };
export const PHOTO_KIND_LETTERS = Object.keys(PHOTO_KIND);
export const isPhotoPalette = (id) => typeof id === "string" && PHOTO_CODE.test(id);
export const photoCode = (letter, accent, base, second) => `p${letter}-${[accent, base, second].map((color) => color.slice(1)).join("-")}`;
// 同一組照片顏色的另一種深淺。
export const recast = (id, letter) => `p${letter}${id.slice(2)}`;

// 彩度很低的（黑白照片、水泥牆）當作沒有顏色：整站就是黑白灰，不要硬塞一個假的顏色。
const GREY = 0.028;
// 黃色調深會變成泥巴色，所以亮的黃色當「塊」用（深色的字壓在上面），不當字的顏色。
const YELLOWISH = (h) => h >= 78 && h <= 118;

function photoSeed(letter, accentHex, baseHex, secondHex) {
  const a = toLch(accentHex);
  const b = toLch(baseHex);
  const s = toLch(secondHex);
  const grey = a.c < GREY;
  // 沒有顏色的照片只留一點點冷暖。
  const hue = grey ? b.h : a.h;
  const tint = b.c < 0.008 ? 0 : clamp(b.c * 0.4, 0.006, 0.02);
  const baseHue = b.c < 0.008 ? hue : b.h;
  // 第二色：要和主色分得開才用照片裡的；分不開就用主色旁邊的色相（不發明對比色）。
  const apart = s.c >= 0.035 && hueGap(s.h, hue) >= 28;
  const hue2 = apart ? s.h : (hue + 25) % 360;
  const c2 = apart ? s.c : a.c * 0.7;
  const paper = fromLch(0.97, grey ? tint * 0.5 : tint * 0.8, baseHue);
  const night = fromLch(0.215, grey ? tint * 0.5 : clamp(tint * 1.6, 0.012, 0.03), baseHue);
  const label = "照你的照片配的顏色";
  const yellow = !grey && YELLOWISH(a.h);

  if (letter === "d") {
    const accent = grey ? fromLch(0.92, tint * 0.5, baseHue) : fromLch(clamp(a.l, 0.74, 0.84), clamp(a.c * 1.2, 0.1, 0.15), hue);
    // 底跟著照片的暗部走，深但不是純黑，看得出是哪一種深色（深酒紅、深綠、深藍）；卡片與換底的那一區各亮一階。
    const deep = grey ? tint * 0.4 : clamp(Math.max(b.c * 0.8, a.c * 0.22), 0.016, 0.045);
    const low = grey ? 0.178 : clamp(0.15 + b.l * 0.1, 0.17, 0.215);
    // 暗部本身沒什麼顏色時，用主色的色相。
    const deepHue = !grey && b.c < 0.02 ? hue : baseHue;
    const ink = fromLch(0.945, grey ? 0.003 : 0.016, baseHue);
    const dark = fromLch(0.19, grey ? 0.004 : 0.025, hue);
    return { label, kind: "dark", bg: fromLch(low, deep, deepHue), ink, accent, onAccent: dark, band: apart && !grey ? fromLch(0.25, clamp(c2 * 0.45, 0.02, 0.045), hue2) : fromLch(low + 0.047, deep * 1.2, deepHue), bandInk: ink, inv: fromLch(0.945, grey ? 0.003 : 0.018, baseHue), invInk: night, card: fromLch(low + 0.094, deep * 1.25, deepHue), brand: fromLch(low, deep, deepHue), on: accent };
  }
  if (letter === "f") {
    // 整頁都是主色：亮的顏色配深字，其餘調深一點配淺字；強調的那一塊用第二色。
    const bright = !grey && (a.l >= 0.74 || yellow);
    const l = grey ? 0.32 : bright ? clamp(a.l, 0.8, 0.86) : clamp(a.l, 0.4, 0.5);
    const c = grey ? tint * 0.6 : clamp(a.c, 0.1, bright ? 0.16 : 0.19);
    const ink = bright ? fromLch(0.22, 0.035, hue) : fromLch(0.965, 0.018, baseHue);
    const dark = fromLch(0.24, grey ? 0.004 : 0.05, hue);
    const accent = bright ? dark : fromLch(0.84, grey ? 0.004 : apart ? clamp(c2, 0.09, 0.15) : 0.03, apart ? hue2 : baseHue);
    return { label, kind: "sat", bg: fromLch(l, c, hue), ink, accent, onAccent: bright ? fromLch(l, c, hue) : dark, band: fromLch(bright ? l + 0.055 : l - 0.065, c * 0.85, hue), bandInk: ink, inv: bright ? dark : fromLch(0.965, 0.018, baseHue), invInk: bright ? fromLch(0.92, c * 0.6, hue) : dark, card: fromLch(bright ? l + 0.04 : l + 0.055, c * 0.92, hue), brand: fromLch(l, c, hue), on: ink };
  }
  if (letter === "s") {
    // 紙白的底，主色是大塊的顏色（深藍、墨綠這種本來就深的留著深，不調亮），第二色的淺調當換底、深調當反過來的那一區。
    const accent = grey ? fromLch(0.25, tint * 0.5, baseHue) : yellow ? fromLch(0.86, clamp(a.c * 1.25, 0.13, 0.175), hue) : a.l < 0.42 ? fromLch(clamp(a.l, 0.32, 0.42), clamp(a.c * 1.1, 0.09, 0.17), hue) : fromLch(clamp(a.l, 0.5, 0.6), clamp(a.c * 1.25, 0.14, 0.215), hue);
    const inv = grey ? night : fromLch(0.37, clamp(c2 * 1.1, 0.075, 0.14), hue2);
    return { label, kind: "sat", bg: fromLch(0.973, grey ? 0.002 : 0.016, grey ? baseHue : yellow ? hue : baseHue), ink: night, accent, onAccent: yellow ? night : paper, ...(yellow ? { mark: inv } : {}), band: grey ? fromLch(0.88, 0.004, baseHue) : fromLch(0.875, clamp(c2 * 0.7, 0.05, 0.1), hue2), bandInk: night, inv, invInk: paper, card: fromLch(0.99, grey ? 0 : 0.006, baseHue), brand: accent, on: yellow ? night : paper };
  }
  // 淺色：底是照片的色調調到很淡，主色收斂一點。
  const accent = grey ? fromLch(0.26, tint * 0.5, baseHue) : yellow ? fromLch(0.83, clamp(a.c, 0.1, 0.15), hue) : fromLch(clamp(a.l * 0.9, 0.42, 0.55), clamp(a.c * 1.05, 0.065, 0.165), hue);
  const inv = grey ? night : fromLch(0.3, clamp(c2 * 0.55, 0.025, 0.06), apart ? hue2 : hue);
  return { label, kind: "light", bg: paper, ink: night, accent, onAccent: yellow ? night : fromLch(0.98, tint * 0.6, baseHue), ...(yellow ? { mark: fromLch(0.47, 0.085, hue - 12) } : {}), band: fromLch(0.915, grey ? 0.004 : clamp(tint * 1.8, 0.016, 0.038), baseHue), bandInk: night, inv, invInk: paper, card: fromLch(0.99, tint * 0.3, baseHue), brand: yellow ? night : accent, on: yellow ? accent : fromLch(0.98, tint * 0.6, baseHue) };
}

// 名稱 → 整組配色：固定的那些，或照片代號算出來的；都不是就是 null。算過的記一些在記憶體裡（數量有上限）。
const derived = new Map();
export function paletteOf(id) {
  if (typeof id !== "string") return null;
  if (Object.hasOwn(PALETTES, id)) return PALETTES[id];
  const match = PHOTO_CODE.exec(id);
  if (!match) return null;
  if (!derived.has(id)) {
    if (derived.size >= 128) derived.delete(derived.keys().next().value);
    const seed = photoSeed(match[1], ...match.slice(2).map((part) => `#${part}`));
    // 分頁小圖示用 brand 配 on，一樣要看得清楚。
    derived.set(id, build({ ...seed, on: ensure(seed.on, seed.brand, 4.6, seed.on) }));
  }
  return derived.get(id);
}
export const paletteKind = (id) => paletteOf(id)?.kind;
// 整頁的底都是鮮豔顏色的配色（搭配規則用）。
const FLOODED = ["blueprint", "cobalt", "mango"];
export const isFlooded = (id) => FLOODED.includes(id) || (isPhotoPalette(id) && id[1] === "f");
// 給客戶看的名稱。照片配的那幾種只差深淺，所以加上深淺才分得出來。
const PHOTO_LABELS = { l: "淺色", d: "深色", s: "鮮豔", f: "鮮豔，整頁上色" };
export const paletteLabel = (id) => (isPhotoPalette(id) ? `照你的照片配的顏色（${PHOTO_LABELS[id[1]]}）` : (paletteOf(id)?.label ?? ""));

export const KIND_LABELS = { light: "淺色", dark: "深色", sat: "鮮豔" };

// 一個配色的 CSS：原始的顏色放在 .site 上（--<底>-<名稱>），每一種底的 class（.sf-<底>）再把它們接到區塊用的那一組變數。
export function paletteCss(name) {
  const { surfaces } = paletteOf(name);
  const raw = SURFACES.flatMap((id) => Object.entries(surfaces[id]).map(([key, value]) => `--${id}-${key}:${value}`)).join(";");
  return `.site{${raw}}`;
}
const KEYS = ["bg", "ink", "muted", "line", "mark", "btn", "on-btn", "card", "on-card", "card-muted", "card-mark", "card-line"];
export const SURFACE_CSS = `${SURFACES.map((id) => `${id === "bg" ? ".site,.sf-bg" : `.sf-${id}`}{${KEYS.map((key) => `--${key}:var(--${id}-${key})`).join(";")};background-color:var(--bg);color:var(--ink)}`).join("\n")}
.on-card{--bg:var(--card);--ink:var(--on-card);--muted:var(--card-muted);--mark:var(--card-mark);--line:var(--card-line);background-color:var(--bg);color:var(--ink)}
`;
