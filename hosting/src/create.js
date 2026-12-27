import { text } from "./content.js";
import { readBytes, readForm } from "./http.js";
import { inspect, LOGO_SIDE_MIN } from "./images.js";
import { CREATE_BODY_MAX, CREATE_BYTES, CREATE_PARTS_MAX, MORE_MAX, PHOTO_MAX, SMALL_MAX, SMALL_SIDE } from "./limits.js";
import { newPhotoId, PHOTO_ERRORS } from "./photos.js";
import { readSeen } from "./seen.js";

// 收下生成的表單：一般表單（沒有照片）或 multipart（有照片）。只負責讀與檢查，不寫資料庫。
// 每一張照片都經過和單張上傳一樣的檢查（src/images.js 的 inspect()）；有一張不行就整份不做，並說出是哪一張。

const megabytes = (bytes) => `${Math.round(bytes / 100_000) / 10} MB`;
const TOO_BIG = `照片加起來太大了，一次最多 ${megabytes(CREATE_BYTES)}。請少放幾張，或先把照片縮小；做好之後還可以再放。`;
// 整個請求就超過上限時，連表單都不拆，所以字也留不住。
const TOO_BIG_BODY = `${TOO_BIG}這次送出的字也沒有留下來，要再寫一次。`;

// 表單裡有幾個欄位：數分隔線。幾百萬個空的小欄位會讓拆表單花掉很多時間與記憶體，所以拆之前先擋。
function countParts(body, type) {
  // 只收瀏覽器會送的寫法（只有 boundary 一個參數）：我們數的和真正拆表單用的才一定是同一條。
  const boundary = /^multipart\/form-data;\s*boundary=(?:"([^"\\]{1,70})"|([\w'()+,./:=?-]{1,70}))\s*$/i.exec(type);
  if (!boundary) return Infinity;
  const mark = new TextEncoder().encode(`--${boundary[1] ?? boundary[2]}`);
  // 對不上時退到「前面已經對上的部分」（KMP），整份只讀一遍；分隔線是一長串 - 也不會變慢。
  const back = new Uint8Array(mark.length);
  for (let at = 1, same = 0; at < mark.length; at += 1) {
    while (same && mark[at] !== mark[same]) same = back[same - 1];
    if (mark[at] === mark[same]) same += 1;
    back[at] = same;
  }
  let count = 0;
  for (let at = body.indexOf(mark[0]), same = 0; at !== -1 && at < body.length; at += 1) {
    while (same && body[at] !== mark[same]) same = back[same - 1];
    if (body[at] === mark[same]) same += 1;
    if (same === mark.length) {
      same = 0;
      count += 1;
      if (count > CREATE_PARTS_MAX + 1) return count;
    }
  }
  return count || Infinity;
}

// 回傳 { data（讀欄位用，get()）, files: { logo: [], cover: [], more: [] }, small: [], seen } 或 { error }。
export async function readCreate(request) {
  const type = request.headers.get("content-type") ?? "";
  const none = { files: { logo: [], cover: [], more: [] }, small: [], seen: "" };
  if (!/^multipart\/form-data\s*;/i.test(type)) {
    const data = await readForm(request);
    return data ? { data, ...none } : { error: "送出的內容太長或格式不對，請再試一次。", status: 400 };
  }
  // 長度要先講清楚；讀的時候自己再數一次（見 readBytes()）。
  const declared = request.headers.get("content-length") ?? "";
  if (!/^\d{1,9}$/.test(declared)) return { error: "送出的內容格式不對，請再試一次。", status: 400 };
  if (Number(declared) > CREATE_BODY_MAX) return { error: TOO_BIG_BODY, status: 413 };
  const body = await readBytes(request, CREATE_BODY_MAX);
  if (!body) return { error: TOO_BIG_BODY, status: 413 };
  if (countParts(body, type) > CREATE_PARTS_MAX + 1) return { error: "送出的內容格式不對，請再試一次。", status: 400 };
  let form;
  try {
    form = await new Response(body, { headers: { "content-type": type } }).formData();
  } catch {
    return { error: "送出的內容格式不對，請再試一次。", status: 400 };
  }
  // 沒選檔案時瀏覽器送的是沒有名字的空欄位；有名字但是空的是「選了、可是讀不到內容」，要留著，後面才說得出是哪一張。
  // 文字欄位裡放檔案、檔案欄位裡放文字都不算。
  const files = (name) => form.getAll(name).filter((file) => typeof file !== "string" && (file.size || file.name));
  const data = { get: (name) => (typeof form.get(name) === "string" ? form.get(name) : "") };
  return { data, files: { logo: files("logo"), cover: files("cover"), more: files("more") }, small: files("small"), seen: data.get("seen") };
}

// 照片 → [{ id, role, type, width, height, turned, alpha, bytes, seen, small }] 或 { error, status }。
export async function readShots({ files, small, seen }) {
  const list = [];
  for (const [role, most, label] of [
    ["logo", 1, "Logo"],
    ["cover", 1, "封面照片"],
    ["more", MORE_MAX, "其他照片"],
  ]) {
    if (files[role].length > most) return { error: `${label}最多 ${most} 張，你選了 ${files[role].length} 張。`, status: 400 };
    files[role].forEach((file, index) => list.push({ role, index, file, label: files[role].length > 1 ? `${label}第 ${index + 1} 張` : label }));
  }
  const measured = readSeen(seen);
  const shots = [];
  let total = 0;
  for (const { role, index, file, label } of list) {
    const name = text(file.name, 40);
    const which = `${label}${name ? `（${name}）` : ""}`;
    if (!file.size) return { error: `${which}是空的，讀不到內容（可能還在雲端，沒有下載下來）。請先打開那張照片，再重新選一次。`, status: 400 };
    const image = file.size > PHOTO_MAX * 2 ? { ok: false, reason: "big" } : inspect(new Uint8Array(await file.arrayBuffer()), role === "logo" ? LOGO_SIDE_MIN : undefined);
    const reason = !image.ok ? image.reason : image.bytes.length > PHOTO_MAX ? "big" : "";
    if (reason) {
      const [status, message] = PHOTO_ERRORS[reason] ?? PHOTO_ERRORS.broken;
      return { error: `${which}不能用：${role === "logo" && reason === "dimensions" ? `Logo 的寬和高都要有 ${LOGO_SIDE_MIN} 像素以上。` : message}`, status };
    }
    total += image.bytes.length;
    if (total > CREATE_BYTES) return { error: TOO_BIG, status: 413 };
    const { type, width, height, turned, alpha, bytes } = image;
    shots.push({ id: newPhotoId(), role, type, width, height, turned, alpha, bytes, seen: role === "more" ? (measured.more[index] ?? null) : measured[role], small: null, vision: null });
  }
  // 給 AI 看的縮小版：瀏覽器照同樣的順序附上。張數對不上或格式不對就不用（只是不看圖，不是錯誤）。
  // 沒有縮小版、但原本就很小的照片，直接看原本的。
  const minis = small.length === shots.length ? small : [];
  for (const [index, shot] of shots.entries()) {
    const mini = minis[index] && minis[index].size <= SMALL_MAX ? inspect(new Uint8Array(await minis[index].arrayBuffer()), 16) : null;
    if (mini?.ok && Math.max(mini.width, mini.height) <= SMALL_SIDE) shot.small = { type: mini.type, bytes: mini.bytes };
    else if (shot.bytes.length <= SMALL_MAX) shot.small = { type: shot.type, bytes: shot.bytes };
  }
  return { shots };
}
