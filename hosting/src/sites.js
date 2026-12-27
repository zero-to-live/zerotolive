import { normalize } from "./content.js";
import { cookie, hash, newSecret } from "./http.js";
import { CLAIM_DAYS, PHOTOS_TOTAL_MAX } from "./limits.js";

// 去掉容易看錯的字（0/o、1/l/i）。
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const SLUG = /^[a-z0-9-]{1,40}$/;

function newSlug() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `site-${Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("")}`;
}

// 建立網站，同時發一把「認領密鑰」給建立的那個瀏覽器。之後放照片、修改網站時，
// 要拿得出這把密鑰（ownsSite()），光知道網址的人改不了。
// shots：一起放上去的照片 [{ id, type, width, height, bytes, seen }]（已經通過 inspect()，代號已經寫在 content 裡）。
// 網站、第一版、照片在同一個 batch 裡：全部成功，或什麼都沒有。
// 回傳 { slug, claimCookie } 或 { error }：total（全部網站放照片的空間滿了）、busy。
export async function createSite(env, content, shots = []) {
  const now = Date.now();
  const secret = newSecret();
  const claimHash = await hash(secret);
  const json = JSON.stringify(content);
  const bytes = shots.reduce((sum, shot) => sum + shot.bytes.length, 0);
  // 空間滿了就先說，不用把照片整批送進資料庫才發現（下面那一句 SQL 還是會再算一次）。
  if (bytes) {
    const row = await env.DB.prepare("SELECT COALESCE(SUM(size), 0) AS total FROM photos").first();
    if (row.total + bytes > PHOTOS_TOTAL_MAX) return { error: "total" };
  }
  // 名稱是亂數產生的，撞名機率極低；真的撞到就換一個再試。
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = newSlug();
    // 第一筆沒有新增（撞名、空間滿了）時，後面的條件也就不成立：照片認的是「這個名稱而且是這把密鑰」的網站。
    let results;
    try {
      results = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO sites (slug, live_version, created_at, claim_hash)
           SELECT ?1, 1, ?2, ?3 WHERE ?4 = 0 OR (SELECT COALESCE(SUM(size), 0) FROM photos) + ?4 <= ?5
           ON CONFLICT (slug) DO NOTHING`,
        ).bind(slug, now, claimHash, bytes, PHOTOS_TOTAL_MAX),
        env.DB.prepare("INSERT INTO site_versions (slug, version, content, created_at) SELECT ?, 1, ?, ? WHERE changes() = 1").bind(slug, json, now),
        ...shots.map((shot) =>
          env.DB.prepare(
            `INSERT INTO photos (id, slug, content_type, size, width, height, created_at, bytes, seen)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE EXISTS (SELECT 1 FROM sites WHERE slug = ?2 AND claim_hash = ?10)`,
          ).bind(shot.id, slug, shot.type, shot.bytes.length, shot.width, shot.height, now, shot.bytes, shot.seen ? JSON.stringify(shot.seen) : null, claimHash),
        ),
      ]);
    } catch (error) {
      // 資料庫忙不過來或照片太大寫不進去：整批都不會寫入，請客戶稍後再試（表單上的字會留著）。
      console.error("createSite", error?.message);
      return { error: "busy" };
    }
    const [{ meta }] = results;
    if (meta.changes === 1) return { slug, claimCookie: cookie(`claim-${slug}`, secret, CLAIM_DAYS) };
    if (bytes) {
      const row = await env.DB.prepare("SELECT COALESCE(SUM(size), 0) AS total FROM photos").first();
      if (row.total + bytes > PHOTOS_TOTAL_MAX) return { error: "total" };
    }
  }
  return { error: "busy" };
}

// 這個瀏覽器是不是建立這個網站的那一個：Cookie 裡的密鑰雜湊後要和資料庫裡的一樣。
export async function ownsSite(env, slug, secret) {
  if (!/^[0-9a-f]{64}$/.test(secret)) return false;
  const row = await env.DB.prepare("SELECT claim_hash FROM sites WHERE slug = ?").bind(slug).first();
  return Boolean(row?.claim_hash) && row.claim_hash === (await hash(secret));
}

// 讀出目前公開的內容與它是第幾版。讀出來再整理一次，資料庫裡即使有舊格式或壞資料也不會直接上畫面。
export async function liveRow(env, slug) {
  const row = await env.DB.prepare(
    "SELECT s.live_version AS version, v.content FROM sites s JOIN site_versions v ON v.slug = s.slug AND v.version = s.live_version WHERE s.slug = ?",
  )
    .bind(slug)
    .first();
  if (!row) return null;
  try {
    const content = normalize(JSON.parse(row.content));
    return content && { version: row.version, content };
  } catch {
    return null;
  }
}

export async function liveSite(env, slug) {
  return (await liveRow(env, slug))?.content ?? null;
}
