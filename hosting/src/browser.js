import { CREATE_PHOTO_BYTES, CREATE_PHOTO_SIDE, LOGO_SHRINK_SIDE, MORE_MAX, PHOTO_MAX, PHOTO_SHRINK_OVER, PHOTO_SHRINK_SIDE, SMALL_SIDE } from "./limits.js";

// 瀏覽器裡跑的腳本（只有後台的網域有，客戶的網站沒有任何腳本）：
// - /_z/create.js：生成的表單。照片縮小、量顏色與明暗，放進隱藏欄位 seen。
// - /_z/upload.js：完成頁換一張照片。做一樣的事，只是一次一張。
// 兩支共用 SHARED（縮圖）與 MEASURE（量照片），不要各寫一份。都不連網路、不碰 Cookie；任何一步失敗就照原樣送出。
// 這只是幫忙：伺服器對每個檔案、每個量到的數字做一樣的檢查（src/images.js、src/seen.js）。
// 寫成字串而不是函式：打包工具會改寫函式的內容，字串不會。

// ---------- 量一張照片 ----------
// measure(像素 RGBA, 寬, 高, 是不是 Logo) → 一個小物件，格式的說明與檢查在 src/seen.js 的 readMeasure()。
// 只有純計算，不碰畫面，所以測試可以直接在 Node 裡跑（tests/photo-look.test.js）。
export const MEASURE = `
  function measure(data, width, height, isLogo) {
    var count = width * height, L = new Float32Array(count), A = new Float32Array(count), B = new Float32Array(count), C = new Float32Array(count), used = [], i, j, k;
    function linear(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    function gamma(v) { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
    function two(v) { return (v < 16 ? "0" : "") + v.toString(16); }
    function hex(l, a, b) {
      var x = Math.pow(l + 0.3963377774 * a + 0.2158037573 * b, 3), y = Math.pow(l - 0.1055613458 * a - 0.0638541728 * b, 3), z = Math.pow(l - 0.0894841775 * a - 1.291485548 * b, 3);
      return two(gamma(4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z)) + two(gamma(-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z)) + two(gamma(-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z));
    }
    function whole(v, low, high) { return Math.round(Math.min(high, Math.max(low, v || 0))); }
    for (i = 0; i < count; i += 1) {
      var r = linear(data[i * 4]), g = linear(data[i * 4 + 1]), b = linear(data[i * 4 + 2]);
      var x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      L[i] = 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z;
      A[i] = 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z;
      B[i] = 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z;
      C[i] = Math.sqrt(A[i] * A[i] + B[i] * B[i]);
      if (data[i * 4 + 3] >= 128) used.push(i);
    }
    var clear = 1 - used.length / count;
    if (used.length < 16) return null;
    // Logo 不透明的底（四邊幾乎同一個顏色）不算 Logo 的顏色。
    var backed = 0;
    if (isLogo && clear < 0.02) {
      var edge = [], el = 0, ea = 0, eb = 0;
      for (i = 0; i < width; i += 1) edge.push(i, (height - 1) * width + i);
      for (i = 0; i < height; i += 1) edge.push(i * width, i * width + width - 1);
      edge.forEach(function (at) { el += L[at]; ea += A[at]; eb += B[at]; });
      el /= edge.length; ea /= edge.length; eb /= edge.length;
      var near = function (at) { return Math.abs(L[at] - el) + Math.abs(A[at] - ea) + Math.abs(B[at] - eb) < 0.09; };
      if (edge.filter(near).length > edge.length * 0.85) {
        var marks = used.filter(function (at) { return !near(at); });
        backed = 1;
        // 底本身就有顏色時（紅底白字），底才是這個 Logo 的顏色，所以留著。
        if (marks.length >= used.length * 0.01 && Math.sqrt(ea * ea + eb * eb) < 0.04) used = marks;
      }
    }
    var n = used.length, meanL = 0, meanC = 0, meanA = 0, meanB = 0, strong = 0, dark = 0, light = 0;
    used.forEach(function (at) { meanL += L[at]; meanC += C[at]; meanA += A[at]; meanB += B[at]; if (C[at] > 0.115) strong += 1; if (L[at] < 0.5) dark += 1; if (L[at] > 0.8) light += 1; });
    meanL /= n; meanC /= n; meanA /= n; meanB /= n;
    var spread = 0;
    used.forEach(function (at) { spread += (L[at] - meanL) * (L[at] - meanL); });
    spread = Math.sqrt(spread / n);

    // 主要的顏色：在 OKLab 裡分群（k-means）。有顏色的點份量比較重，所以小小一塊鮮豔的招牌不會被一大片灰牆蓋過去；
    // 群心也照彩度加權，所以拿到的是那一群裡「看起來就是那個顏色」的顏色，不是被陰影平均掉的泥巴色。
    var K = 7, centers = [], weight = new Float32Array(count), group = new Int8Array(count);
    used.forEach(function (at) { weight[at] = 0.12 + Math.min(C[at], 0.2) * 9; });
    function gap(at, c) { var dl = (L[at] - c[0]) * 0.65, da = (A[at] - c[1]) * 2, db = (B[at] - c[2]) * 2; return dl * dl + da * da + db * db; }
    centers.push([meanL, meanA, meanB]);
    while (centers.length < K) {
      var far = -1, best = 0;
      for (j = 0; j < n; j += 1) {
        var at = used[j], d = 9;
        for (k = 0; k < centers.length; k += 1) d = Math.min(d, gap(at, centers[k]));
        d *= weight[at];
        if (d > best) { best = d; far = at; }
      }
      if (far < 0 || best < 0.0004) break;
      centers.push([L[far], A[far], B[far]]);
    }
    var sums;
    for (var round = 0; round < 10; round += 1) {
      sums = centers.map(function () { return [0, 0, 0, 0, 0]; });
      for (j = 0; j < n; j += 1) {
        var p = used[j], pick = 0, least = Infinity;
        for (k = 0; k < centers.length; k += 1) { var q = gap(p, centers[k]); if (q < least) { least = q; pick = k; } }
        group[p] = pick;
        var s = sums[pick], w = weight[p];
        s[0] += L[p] * w; s[1] += A[p] * w; s[2] += B[p] * w; s[3] += w; s[4] += 1;
      }
      centers = centers.map(function (c, index) { var s = sums[index]; return s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : c; });
    }
    var colors = centers.map(function (c, index) { return { l: c[0], a: c[1], b: c[2], share: sums[index][4] / n }; }).filter(function (c) { return c.share >= 0.004; });
    colors.sort(function (p, q) { return q.share - p.share; });
    var kept = [];
    colors.forEach(function (c) {
      for (var m = 0; m < kept.length; m += 1) {
        var o = kept[m];
        if (Math.abs(c.l - o.l) * 0.65 + (Math.abs(c.a - o.a) + Math.abs(c.b - o.b)) * 2 < 0.075) { o.share += c.share; return; }
      }
      kept.push(c);
    });

    // 雜亂程度：相鄰兩點的明暗差。分成九格，知道哪裡乾淨（可以放字）、哪裡是主角。
    var cells = [0, 0, 0, 0, 0, 0, 0, 0, 0], sizes = [0, 0, 0, 0, 0, 0, 0, 0, 0], fx = 0, fy = 0, fw = 0, edges = 0;
    for (var yy = 1; yy < height - 1; yy += 1) {
      for (var xx = 1; xx < width - 1; xx += 1) {
        var o2 = yy * width + xx, slope = Math.min(0.5, Math.abs(L[o2 + 1] - L[o2 - 1]) + Math.abs(L[o2 + width] - L[o2 - width]));
        var cell = Math.min(2, Math.floor((yy * 3) / height)) * 3 + Math.min(2, Math.floor((xx * 3) / width));
        cells[cell] += slope; sizes[cell] += 1; edges += slope;
        // 主角：線條多、顏色和整張的平均差很多的地方；靠中間的稍微加分。
        var cx = xx / width - 0.5, cy = yy / height - 0.5, stand = slope * 1.2 + Math.sqrt(Math.pow(A[o2] - meanA, 2) + Math.pow(B[o2] - meanB, 2)) * 2.5;
        stand *= stand * (1.15 - (cx * cx + cy * cy));
        fx += (xx / width) * stand; fy += (yy / height) * stand; fw += stand;
      }
    }
    fx = fw ? fx / fw : 0.5; fy = fw ? fy / fw : 0.5;
    var third = function (v) { return v < 0.42 ? 0 : v > 0.58 ? 2 : 1; };
    return {
      c: kept.slice(0, 6).map(function (c) { return [hex(c.l, c.a, c.b), whole(c.share * 1000, 1, 1000)]; }),
      l: whole(meanL * 100, 0, 100),
      k: whole(spread * 250, 0, 100),
      s: whole(meanC * 500, 0, 100),
      v: whole((strong / n) * 100, 0, 100),
      w: whole(meanC < 0.008 ? 0 : ((meanB * 0.85 + meanA * 0.5) / meanC) * 100, -100, 100),
      e: cells.map(function (value, index) { return whole((value / Math.max(1, sizes[index])) * 60, 0, 9); }).join(""),
      b: whole((edges / Math.max(1, (width - 2) * (height - 2))) * 600, 0, 100),
      f: third(fy) * 3 + third(fx),
      t: whole(clear * 100, 0, 100),
      d: whole((dark / n) * 100, 0, 100),
      g: whole((light / n) * 100, 0, 100),
      o: backed
    };
  }
`;

// ---------- 縮圖與讀檔 ----------
const SHARED = `
  var LIMIT = ${PHOTO_MAX - 100_000};
  ${MEASURE}
  function open(file) { return createImageBitmap(file, { imageOrientation: "from-image" }); }
  function draw(bitmap, side, white) {
    var scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    var context = canvas.getContext("2d", { willReadFrequently: side <= 200 });
    if (white) { context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  function blobOf(canvas, type, quality) { return new Promise(function (resolve) { canvas.toBlob(resolve, type, quality); }); }
  // 依序試幾種大小，第一個夠小的就用；都不行就是 null（照原檔送出）。
  function encode(bitmap, steps, limit, type) {
    var step = 0;
    function next() {
      return blobOf(draw(bitmap, steps[step][0], type === "image/jpeg"), type, steps[step][1]).then(function (blob) {
        step += 1;
        if (blob && blob.type === type && blob.size <= limit) return blob;
        return step < steps.length ? next() : null;
      });
    }
    return next();
  }
  // 量一張照片：先縮到長邊 96 點再算，不到一眨眼。r 是寬高比（轉正之後的）。
  function look(bitmap, isLogo) {
    try {
      var canvas = draw(bitmap, 96, false);
      var found = measure(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, isLogo);
      if (found) found.r = Math.min(2000, Math.max(5, Math.round((bitmap.width / bitmap.height) * 100)));
      return found;
    } catch (error) { return null; }
  }
  function named(blob, name) { return new File([blob], name + (blob.type === "image/png" ? ".png" : ".jpg"), { type: blob.type }); }
  function put(input, files) {
    var transfer = new DataTransfer();
    files.forEach(function (file) { transfer.items.add(file); });
    input.files = transfer.files;
  }
  // Logo 有透明的地方要存成 PNG（JPEG 會把透明變成白底）。
  function logoBlob(bitmap, file, found) {
    if (file.size <= 150000 && Math.max(bitmap.width, bitmap.height) <= ${LOGO_SHRINK_SIDE}) return Promise.resolve(null);
    return encode(bitmap, [[${LOGO_SHRINK_SIDE}, 0.9], [400, 0.85]], 400000, !found || found.t > 0 ? "image/png" : "image/jpeg");
  }
  var able = window.createImageBitmap && window.DataTransfer && window.File && window.Promise;
`;

// 完成頁：一次放一張。檔案太大才縮小；不管有沒有縮，都量一次顏色。
export const UPLOAD_JS = `(function () {
  "use strict";
  var OVER = ${PHOTO_SHRINK_OVER};
  var SIDE = ${PHOTO_SHRINK_SIDE};
  var STEPS = [[SIDE, 0.85], [1600, 0.8], [1200, 0.75]];
  ${SHARED}
  var form = document.querySelector("form[data-photo-form]");
  if (!form || !able) return;
  var input = form.querySelector('input[type="file"]');
  var seen = form.querySelector('input[name="seen"]');
  var slot = form.querySelector('select[name="slot"]');
  var button = form.querySelector('button[type="submit"]');
  var label = button.textContent;
  var sending = false;

  form.addEventListener("submit", function (event) {
    var file = input.files && input.files[0];
    if (sending || !file) return;
    event.preventDefault();
    sending = true;
    button.disabled = true;
    button.textContent = "處理中…";
    seen.value = "";
    open(file)
      .then(function (bitmap) {
        var isLogo = slot.value === "logo";
        var found = look(bitmap, isLogo);
        if (found) seen.value = JSON.stringify(found);
        if (isLogo) return logoBlob(bitmap, file, found);
        if (file.size <= OVER && Math.max(bitmap.width, bitmap.height) <= SIDE) return null;
        return encode(bitmap, STEPS, LIMIT, "image/jpeg");
      })
      .then(function (blob) { if (blob) put(input, [named(blob, "photo")]); })
      .catch(function () {})
      .then(function () { form.submit(); });
  });

  window.addEventListener("pageshow", function () {
    sending = false;
    button.disabled = false;
    button.textContent = label;
  });
})();
`;

// 生成的表單：選好照片馬上畫一張小圖（用 canvas，不是 <img>，所以不用放寬 img-src），按「生成」時縮小、量好再送出。
export const CREATE_JS = `(function () {
  "use strict";
  ${SHARED}
  var form = document.querySelector("form[data-create-form]");
  if (!form) return;
  // 介紹太短：送出前先問幾題（src/ask.js），只問還沒說到的，而且只問一次。照片與寫好的字都還在頁面上。
  var panel = form.querySelector("[data-ask]");
  var skip = form.querySelector("[data-skip]");
  var asked = form.querySelector('input[name="asked"]');
  var inputs = Array.prototype.slice.call(panel.querySelectorAll("input"));
  var shownAt = 0;
  function reveal() { asked.value = "1"; panel.hidden = false; skip.hidden = false; }
  function stop(event) { event.preventDefault(); event.stopImmediatePropagation(); }
  // 畫面剛捲動，連按兩下的第二下會按到新的位置：剛出現的一瞬間不算。
  function early() { return Date.now() - shownAt < 600; }
  form.addEventListener("submit", function (event) {
    if (early()) return stop(event);
    var said = form.querySelector('textarea[name="prompt"]').value.trim();
    var photos = Array.prototype.some.call(form.querySelectorAll('input[type="file"]'), function (input) { return input.name !== "small" && input.files.length; });
    if (asked.value || (!said && !photos) || said.replace(/\\s/g, "").length >= Number(panel.dataset.under)) return;
    // 沒有接 AI 又一個字都沒寫：交給下面的檢查去說。
    if (!said && !form.querySelector('input[name="small"]')) return;
    var open = inputs.filter(function (input) {
      var row = input.closest("[data-told]");
      row.hidden = !input.value && new RegExp(row.dataset.told).test(said);
      return !row.hidden;
    });
    if (!open.length) return;
    stop(event);
    reveal();
    shownAt = Date.now();
    open[0].focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
  });
  // 在答案裡按 Enter 是到下一題，最後一題才送出（注音選字的 Enter 不算）。
  panel.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
    var open = inputs.filter(function (input) { return !input.closest("[data-told]").hidden; });
    var next = open[open.indexOf(event.target) + 1];
    if (next) { event.preventDefault(); next.focus(); }
  });
  skip.addEventListener("click", function () {
    if (early() || !form.reportValidity()) return;
    inputs.forEach(function (input) { input.value = ""; });
    form.querySelector('button[type="submit"]').click();
  });
  // 按上一頁回來：瀏覽器會填回舊的答案，要讓他看得到，不能藏著送出去。
  window.addEventListener("pageshow", function () {
    if (!inputs.some(function (input) { return input.value; })) return;
    inputs.forEach(function (input) { input.closest("[data-told]").hidden = false; });
    reveal();
  });
  if (!able) return;
  var seen = form.querySelector('input[name="seen"]');
  var small = form.querySelector('input[name="small"]');
  var button = form.querySelector('button[type="submit"]');
  var label = button.textContent;
  var words = form.querySelector('textarea[name="prompt"]');
  var status = form.querySelector("[data-status]");
  var sending = false;
  var MORE_LIMIT = ${MORE_MAX};
  var slots = ["logo", "cover", "more"].map(function (name) { return form.querySelector('input[name="' + name + '"]'); });
  // 每一個檔案處理好的結果，重選同一張不用再算一次。
  var cache = new Map();

  function prepare(file, isLogo) {
    var key = (isLogo ? "l" : "p") + file.name + file.size + file.lastModified;
    if (!cache.has(key)) {
      cache.set(key, open(file).then(function (bitmap) {
        var found = look(bitmap, isLogo);
        var thumb = draw(bitmap, 240, false);
        var tidy = isLogo ? logoBlob(bitmap, file, found) : file.size <= ${CREATE_PHOTO_BYTES} && Math.max(bitmap.width, bitmap.height) <= ${CREATE_PHOTO_SIDE} ? Promise.resolve(null) : encode(bitmap, [[${CREATE_PHOTO_SIDE}, 0.82], [1400, 0.78], [1200, 0.72]], ${CREATE_PHOTO_BYTES}, "image/jpeg").then(function (blob) { return blob || encode(bitmap, [[1200, 0.6]], LIMIT, "image/jpeg"); });
        return Promise.all([tidy, small ? encode(bitmap, [[${SMALL_SIDE}, 0.7]], 120000, "image/jpeg") : null]).then(function (made) {
          return { found: found, thumb: thumb, file: made[0] ? named(made[0], file.name.replace(/\\.[^.]*$/, "")) : file, small: made[1] };
        });
      }).catch(function () { return { failed: true, file: file }; }));
    }
    return cache.get(key);
  }

  // soft：只是告訴他，不擋送出。
  function say(input, text, soft) {
    form.querySelector('[data-say="' + input.name + '"]').textContent = text;
    input.setCustomValidity(soft ? "" : text);
  }
  // 其他照片可以分幾次選：新選的接在原本的後面，同一張不重複，超過的不收。
  var kept = [];
  function merge(input) {
    if (input.name !== "more") return "";
    var all = kept.slice();
    Array.prototype.slice.call(input.files).forEach(function (file) {
      if (!all.some(function (one) { return one.name === file.name && one.size === file.size && one.lastModified === file.lastModified; })) all.push(file);
    });
    var over = all.length - MORE_LIMIT;
    kept = all.slice(0, MORE_LIMIT);
    put(input, kept);
    return over > 0 ? "這裡最多放 " + MORE_LIMIT + " 張，後面的 " + over + " 張沒有放進來。" : "";
  }
  function drop(input, index) {
    var left = Array.prototype.slice.call(input.files).filter(function (file, at) { return at !== index; });
    if (input.name === "more") kept = left;
    put(input, left);
    show(input, "");
    input.focus();
  }
  function show(input, message) {
    var files = Array.prototype.slice.call(input.files);
    var box = form.querySelector('[data-thumbs="' + input.name + '"]');
    say(input, message || "", true);
    box.textContent = "";
    if (files.length > (input.name === "more" ? ${MORE_MAX} : 1)) return;
    Promise.all(files.map(function (file) { return prepare(file, input.name === "logo"); })).then(function (done) {
      if (!done.every(function (one, index) { return input.files[index] === files[index]; }) || input.files.length !== files.length) return;
      box.textContent = "";
      done.forEach(function (one, index) {
        if (one.thumb) {
          one.thumb.setAttribute("role", "img");
          one.thumb.setAttribute("aria-label", files[index].name);
          var item = document.createElement("span"), cross = document.createElement("button");
          item.className = "thumb";
          cross.type = "button";
          cross.setAttribute("aria-label", "拿掉「" + files[index].name + "」");
          cross.addEventListener("click", function () { drop(input, index); });
          item.appendChild(one.thumb);
          item.appendChild(cross);
          box.appendChild(item);
        }
        else say(input, "「" + files[index].name + "」打不開，請換一張 JPEG、PNG 或 WebP（iPhone 的 HEIC 照片：在手機上把照片截圖，再選那張截圖）。");
      });
    });
  }
  if (words) words.addEventListener("input", function () { words.setCustomValidity(""); });
  slots.forEach(function (input) {
    input.addEventListener("change", function () { show(input, merge(input)); });
    if (input.files.length) show(input, merge(input));
  });

  form.addEventListener("submit", function (event) {
    if (sending) { event.preventDefault(); return; }
    // 沒有接 AI 時一定要寫一句話：先在這裡擋下來，照片才不用重選。
    if (words && !small && !words.value.trim()) { event.preventDefault(); words.setCustomValidity("請先寫一兩句話，告訴我們你要做什麼網站。"); words.reportValidity(); return; }
    var picked = slots.map(function (input) { return Array.prototype.slice.call(input.files); });
    if (!picked.some(function (files) { return files.length; })) { sending = true; button.textContent = "生成中…"; return; }
    event.preventDefault();
    sending = true;
    button.disabled = true;
    button.textContent = "正在看你的照片…";
    status.textContent = "正在看你的照片，請等一下。";
    seen.value = "";
    Promise.all(picked.map(function (files, at) { return Promise.all(files.map(function (file) { return prepare(file, at === 0); })); }))
      .then(function (done) {
        done.forEach(function (list, at) { if (list.length) put(slots[at], list.map(function (one) { return one.file; })); });
        var found = done.map(function (list) { return list.map(function (one) { return one.found || null; }); });
        seen.value = JSON.stringify({ logo: found[0][0] || null, cover: found[1][0] || null, more: found[2] });
        var minis = [].concat.apply([], done).map(function (one) { return one.small; });
        if (small && minis.every(Boolean)) put(small, minis.map(function (blob, index) { return named(blob, "small-" + index); }));
        button.textContent = "生成中…";
      })
      .catch(function () {})
      .then(function () { form.submit(); });
  });

  window.addEventListener("pageshow", function () {
    sending = false;
    button.disabled = false;
    button.textContent = label;
    status.textContent = "";
    // 按上一頁回來：檔案還在，小圖要重新畫。
    slots.forEach(function (input) { if (input.files.length) { if (input.name === "more") kept = []; show(input, merge(input)); } });
  });
})();
`;
