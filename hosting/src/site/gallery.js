import { section } from "./base.js";
import { galleryShots, shapeClass } from "./parts.js";
import { ratioOf } from "../seen.js";

// 照片區（個人作品是「作品」）的幾種排法。只放客戶自己上傳的照片，最多六張；沒有照片整區不出現。
// 這裡放的常常是商品，切掉一半就看不出在賣什麼，所以框一律跟著照片的形狀開（parts.js 的 .ar-<形狀>）：
// 每一張至少看得到八成。一樣大的格子放不下的那一張，完整顯示、旁邊留底（.fit）。

const ratio = (shot) => (shot.form ? ratioOf(shot.form) : 1);
const item = (shot, extra = "") => {
  const names = [shapeClass(shot.form), extra].filter(Boolean).join(" ");
  return `<li${names ? ` class="${names}"` : ""}>${shot.html}</li>`;
};
const list = (shots, className) => `<ul class="${className} count-${shots.length}">${shots.map((shot) => item(shot)).join("")}</ul>`;
const title = (ctx) => `<div class="head"><h2 id="gallery">${ctx.galleryTitle}</h2></div>`;

// 一張照片在這個比例的框裡看得到幾成。
const visible = (shot, box) => Math.min(ratio(shot) / box, box / ratio(shot));
// 一樣大的格子用哪一種框：讓最吃虧的那一張看得到最多。
const BOXES = ["4x5", "1x1", "4x3", "3x2"];
export const boxFor = (shots) => BOXES.reduce((best, box) => (Math.min(...shots.map((shot) => visible(shot, ratioOf(box)))) > Math.min(...shots.map((shot) => visible(shot, ratioOf(best)))) + 0.001 ? box : best));

// 緊貼的排法怎麼分列：同一列一樣高，每一列的寬高比加起來接近 3，太擠或太空都扣分。最多六張，每一種切法都試。
export function rowsOf(shots) {
  let best = [shots];
  let least = Infinity;
  for (let cuts = 0; cuts < 1 << Math.max(0, shots.length - 1); cuts += 1) {
    const rows = [[]];
    shots.forEach((shot, index) => {
      rows.at(-1).push(shot);
      if (cuts & (1 << index) && index < shots.length - 1) rows.push([]);
    });
    const cost = rows.reduce((sum, row) => sum + Math.log(row.reduce((total, shot) => total + ratio(shot), 0) / 3) ** 2, 0) / rows.length;
    if (cost < least - 1e-9) [best, least] = [rows, cost];
  }
  return best;
}

// 只有一張直的或方的：標題在左、照片在右，不然照片旁邊空一大塊。橫的照片夠寬，照原本的放。
const lone = (shots) => (shots.length === 1 && ratio(shots[0]) < 1.4 ? " one" : "");
const LONE = (name) => `
@media (min-width:46.01rem){
.${name}.one .wrap{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:var(--s4);align-items:start}
.${name}.one .head{margin-bottom:0}
.${name}.one li{margin-left:auto}
}`;

export const VARIANTS = {
  // 三欄，中間那一欄往下錯開；每一張維持自己的形狀。
  stagger: {
    html(ctx) {
      const shots = galleryShots(ctx, { width: 720, height: 960 });
      return section(ctx, "gallery", "g-stagger", `${title(ctx)}\n${list(shots, "shots")}`, lone(shots));
    },
    css: `
.g-stagger .shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.25rem;align-items:start}
.g-stagger .photo{aspect-ratio:var(--ar,1);border-radius:var(--r)}
.g-stagger li:nth-child(3n+2){margin-top:3rem}
.g-stagger .shots.count-1{grid-template-columns:minmax(0,1fr)}
.g-stagger .shots.count-1 li{width:min(100%,calc(var(--ar,1) * 37rem))}
.g-stagger .shots.count-2,.g-stagger .shots.count-4{grid-template-columns:repeat(2,minmax(0,1fr));max-width:56rem}
.g-stagger .shots.count-2 li:nth-child(n),.g-stagger .shots.count-4 li:nth-child(n){margin-top:0}
.g-stagger .shots.count-2 li:nth-child(2n),.g-stagger .shots.count-4 li:nth-child(2n){margin-top:3rem}
.g-stagger .shots li.pano:nth-child(n){grid-column:1/-1;margin-top:0}
@media (max-width:46rem){
.g-stagger .shots,.g-stagger .shots.count-2,.g-stagger .shots.count-4{grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}
.g-stagger .shots li:nth-child(n){margin-top:0}
.g-stagger .shots li:nth-child(2n){margin-top:1.75rem}
.g-stagger .shots.count-1{grid-template-columns:minmax(0,1fr)}
.g-stagger .shots.count-1 li{margin-top:0}
}${LONE("g-stagger")}`,
  },

  // 緊貼著排成幾列，同一列一樣高，像相簿的一整頁。
  mosaic: {
    html(ctx) {
      const shots = galleryShots(ctx, { width: 900, height: 900 });
      return section(ctx, "gallery", "g-mosaic", `${title(ctx)}\n<div class="shots">${rowsOf(shots).map((row) => list(row, "row")).join("")}</div>`, lone(shots));
    },
    css: `
.g-mosaic .shots,.g-mosaic .row{display:flex;gap:.375rem}
.g-mosaic .shots{flex-direction:column}
.g-mosaic li{flex:0 1 calc(var(--ar,1) * 34rem);min-width:0}
.g-mosaic .photo{aspect-ratio:var(--ar,1)}
@media (max-width:46rem){
.g-mosaic .shots{flex-flow:row wrap}
.g-mosaic .row{display:contents}
.g-mosaic li{flex:calc(var(--ar,1) * 10) 1 calc(var(--ar,1) * 10rem)}
}${LONE("g-mosaic")}`,
  },

  // 每一張都裱了框、留白邊，大小不一地掛在牆上。
  hang: {
    html: (ctx) => section(ctx, "gallery", "g-hang", `${title(ctx)}\n${list(galleryShots(ctx, { width: 1000, height: 1000 }), "hang")}`),
    css: `
.g-hang .head h2{font-family:var(--body);font-size:1rem;font-weight:400;letter-spacing:.3em;color:var(--mark);display:flex;align-items:center;gap:1.25rem;padding:0;border:0;text-decoration:none}
.g-hang .head{display:block}
.g-hang .head h2::after{content:"";flex:1;height:1px;background:var(--line)}
.g-hang .hang{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:3.5rem 4rem}
.g-hang .hang li{width:calc((100% - 8rem) / 3);background:var(--card);padding:clamp(.875rem,2vw,1.75rem);border:.4375rem solid color-mix(in srgb,var(--ink) 82%,var(--bg));box-shadow:0 1.75rem 2.5rem -1.25rem rgba(0,0,0,.6)}
.g-hang .hang li:nth-child(3n+1){width:calc((100% - 8rem) / 3 * 1.2)}
.g-hang .hang li:nth-child(3n+2){width:calc((100% - 8rem) / 3 * .8)}
.g-hang .hang.count-1 li:nth-child(n){width:min(100%,calc(var(--ar,1) * 34rem))}
.g-hang .hang li.pano:nth-child(n){width:100%}
.g-hang .hang.count-2 li:nth-child(n){width:min(calc((100% - 4rem) / 2 * .9),calc(var(--ar,1) * 34rem))}
.g-hang .photo{aspect-ratio:var(--ar,1);background:var(--card)}
.g-hang .photo img{object-fit:contain}
@media (max-width:56rem){
.g-hang .hang{gap:2.5rem 2rem}
.g-hang .hang li:nth-child(n),.g-hang .hang.count-2 li:nth-child(n){width:calc((100% - 2rem) / 2)}
.g-hang .hang.count-1 li:nth-child(n){width:100%}
}
@media (max-width:46rem){
.g-hang .hang li:nth-child(n),.g-hang .hang.count-2 li:nth-child(n){width:100%}
.g-hang .hang li:nth-child(2n){width:78%;margin-left:auto}
}`,
  },

  // 整齊的格子，每一張一樣大；框的比例看這幾張照片決定。只有一張、或很長的橫幅，照自己的形狀放。
  grid: {
    html(ctx) {
      const shots = galleryShots(ctx, { width: 900, height: 675 }, false);
      const alone = (shot) => shots.length === 1 || ratio(shot) > 2.2;
      const cells = shots.filter((shot) => !alone(shot));
      const box = boxFor(cells.length ? cells : shots);
      const inner = shots.map((shot) => (alone(shot) ? item(shot, "alone") : `<li class="ar-${box}${visible(shot, ratioOf(box)) < 0.8 ? " fit" : ""}">${shot.html}</li>`)).join("");
      return section(ctx, "gallery", "g-grid", `${title(ctx)}\n<ul class="shots count-${shots.length}">${inner}</ul>`, lone(shots));
    },
    css: `
.g-grid .shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.25rem}
.g-grid .photo{aspect-ratio:var(--ar,1);border-radius:var(--r);border:var(--edge)}
.g-grid .fit .photo{background:var(--card)}
.g-grid .fit .photo img{object-fit:contain;object-position:50% 50%}
.g-grid .shots.count-1{grid-template-columns:minmax(0,1fr)}
.g-grid .shots.count-1 li{width:min(100%,calc(var(--ar,1) * 37rem))}
.g-grid .shots.count-2,.g-grid .shots.count-4{grid-template-columns:repeat(2,minmax(0,1fr));max-width:60rem}
.g-grid .shots.count-5{grid-template-columns:repeat(6,minmax(0,1fr))}
.g-grid .shots.count-5 li{grid-column:span 2}
.g-grid .shots.count-5 li:nth-child(-n+2){grid-column:span 3}
.g-grid .shots li.alone:nth-child(n){grid-column:1/-1}
@media (max-width:46rem){
.g-grid .shots,.g-grid .shots.count-5{grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}
.g-grid .shots.count-5 li:nth-child(n){grid-column:auto}
.g-grid .shots li:first-child:nth-last-child(odd){grid-column:span 2}
.g-grid .shots li.alone:nth-child(n){grid-column:1/-1}
.g-grid .shots.count-1{grid-template-columns:minmax(0,1fr)}
}${LONE("g-grid")}`,
  },
};
