// 顏色的換算（OKLab／OKLCH）：這個色彩空間裡「差多少」和眼睛看到的差不多，調深淺時色相不會跑掉。
// 只有純函式。l 是 0–1，c 是彩度（0 是灰，網頁上最鮮豔大約 0.3），h 是色相（0–360 度：紅 29、橘 55、黃 100、綠 145、青 195、藍 260、紫 305）。
const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const gamma = (value) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

export function toLch(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

function toRgb(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

// 螢幕顯示不出來的顏色：深淺與色相不變，只把彩度降到顯示得出來。
export function fromLch(l, c, h) {
  let rgb = toRgb(l, c, h);
  if (rgb.some((value) => value < -0.0005 || value > 1.0005)) {
    let [low, high] = [0, c];
    for (let step = 0; step < 12; step += 1) {
      const middle = (low + high) / 2;
      if (toRgb(l, middle, h).some((value) => value < -0.0005 || value > 1.0005)) high = middle;
      else low = middle;
    }
    rgb = toRgb(l, low, h);
  }
  return `#${rgb.map((value) => Math.round(255 * gamma(Math.min(1, Math.max(0, value)))).toString(16).padStart(2, "0")).join("")}`;
}

// 兩個色相差幾度（0–180）。
export const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
