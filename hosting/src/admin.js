import { escape, page } from "./html.js";
import { hash, hmac, readCookie, readForm, redirect } from "./http.js";
import { readUsage, today } from "./usage.js";

// 站長的 AI 紀錄頁：GET /admin/ai。只有數字，不能改任何東西，也看不到客戶的內容。
// 密碼是 Worker 的 secret ADMIN_KEY（站長自己設，至少 20 個字）；沒設定或太短，整個 /admin 都是 404。
// 登入後的 Cookie 是用 ADMIN_KEY 算的簽章，換密碼就全部失效。

const COOKIE = "__Host-admin";
const HOURS = 12;
const KEY_MIN = 20;
export const ADMIN_PATH = /^\/admin\/ai(\/login)?$/;
export const hasAdmin = (env) => typeof env?.ADMIN_KEY === "string" && env.ADMIN_KEY.length >= KEY_MIN;

// 先各自雜湊再比，長度與內容都不會從花的時間看出來。
async function same(a, b) {
  const [left, right] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}
const sign = (env, until) => hmac(env.ADMIN_KEY, `admin-ai|${until}`);
async function signedIn(request, env) {
  const [, until, signature] = /^(\d{13})\.([0-9a-f]{64})$/.exec(readCookie(request, COOKIE)) ?? [];
  return Boolean(until) && Number(until) > Date.now() && same(signature, await sign(env, until));
}

export const STYLE_ADMIN = `
.usage{width:100%;border-collapse:collapse;margin:1rem 0;font-variant-numeric:tabular-nums}
.usage th,.usage td{padding:.625rem .5rem;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}
.usage th{font-size:.875rem;color:#4b5563}
.usage ul{margin:0;padding:0;list-style:none}
.usage th,.usage td{white-space:nowrap}
.wide{overflow-x:auto}
`;

const WHY = { quota: "免費額度用完", busy: "太忙或沒回應", invalid: "寫出來的不能用", model: "模型不能用", error: "其他錯誤", over: "超過每日上限，沒有送出" };
const money = (usd) => `${usd.toFixed(usd > 0 && usd < 0.01 ? 4 : 2)} 美元`;

const loginPage = (error = "", status = 200) =>
  page({
    status,
    form: true,
    title: "AI 使用紀錄｜ZeroToLive",
    body: `<main>
<h1>AI 使用紀錄</h1>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}
<form method="post" action="/admin/ai/login">
<label for="key">站長密碼</label>
<input id="key" name="key" type="password" autocomplete="current-password" required maxlength="200">
<button type="submit">登入</button>
</form>
</main>`,
  });

export function usagePage({ rows, spentToday, limit }) {
  const days = new Map();
  for (const row of rows) {
    const day = days.get(row.day) ?? { cloudflare: 0, openai: 0, usd: 0, neurons: 0, why: new Map() };
    if (row.outcome !== "over") day[row.provider] += row.count;
    day.usd += row.micro_usd / 1e6;
    day.neurons += row.neurons;
    if (row.outcome !== "ok") {
      const label = `${row.provider === "openai" ? "GPT" : "Cloudflare"}：${WHY[row.outcome] ?? WHY.error}`;
      day.why.set(label, (day.why.get(label) ?? 0) + row.count);
    }
    days.set(row.day, day);
  }
  const now = days.get(today());
  const bad = now ? [...now.why].filter(([label]) => label.startsWith("Cloudflare")).reduce((sum, [, count]) => sum + count, 0) : 0;
  const state = !now ? "今天還沒有人用到 AI。" : bad ? `今天 Cloudflare 有 ${bad} 次沒成功。` : "今天 Cloudflare 都正常。";
  return page({
    title: "AI 使用紀錄｜ZeroToLive",
    body: `<main>
<h1>AI 使用紀錄</h1>
<p>${state}GPT 今天花了 ${money(spentToday)}，上限是 ${money(limit)}。${spentToday >= limit * 0.9 ? "快到或已經到上限，今天可能不會再用 GPT。" : ""}</p>
${
  days.size
    ? `<div class="wide"><table class="usage">
<thead><tr><th scope="col">日期</th><th scope="col">Cloudflare</th><th scope="col">GPT</th><th scope="col">GPT 花費</th><th scope="col">沒成功的原因</th></tr></thead>
<tbody>${[...days]
        .map(
          ([day, value]) =>
            `<tr><th scope="row">${escape(day)}</th><td>${value.cloudflare} 次</td><td>${value.openai} 次</td><td>${money(value.usd)}</td><td>${value.why.size ? `<ul>${[...value.why].map(([label, count]) => `<li>${escape(label)}，${count} 次</li>`).join("")}</ul>` : "沒有"}</td></tr>`,
        )
        .join("")}</tbody>
</table></div>
<p class="muted small">寫一次文案、看一張照片各算一次。GPT 的花費是照用量算的，實際金額以 OpenAI 的帳單為準。</p>`
    : ""
}
</main>`,
  });
}

export async function handleAdmin(request, env, { login, method }) {
  if (login) {
    if (method !== "POST") return redirect("/admin/ai");
    const form = await readForm(request);
    if (!form || !(await same(form.get("key") ?? "", env.ADMIN_KEY))) return loginPage("密碼不對，請再試一次。", 403);
    const until = Date.now() + HOURS * 3600_000;
    return redirect("/admin/ai", [`${COOKIE}=${until}.${await sign(env, until)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${HOURS * 3600}`]);
  }
  if (method !== "GET") return new Response(null, { status: 405 });
  if (!(await signedIn(request, env))) return loginPage();
  const usage = await readUsage(env).catch((error) => console.error("readUsage", error?.message));
  return usage ? usagePage(usage) : page({ status: 503, title: "AI 使用紀錄｜ZeroToLive", body: "<main>\n<h1>現在讀不到紀錄</h1>\n<p>資料庫沒有回應，或還沒有更新到最新的表格。請稍後再試。</p>\n</main>" });
}
