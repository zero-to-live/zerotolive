// AI 的用量：記下每天各用幾次、結果如何、花多少，以及付費那一家（OpenAI）的每日上限。
// 只記數字，不記客戶寫的字。記不進去不影響生成；但是「上限」查不到就不准花錢。

const DAYS_KEPT = 90;
export const OUTCOMES = ["ok", "quota", "busy", "invalid", "model", "error", "over"];

// 台北時間的日期（Cloudflare 的免費額度在 UTC 零點重置，也就是台北早上 8 點；這裡照站長看的日期算）。
export const today = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);

export async function recordUsage(env, { kind, provider, outcome, neurons = 0, usd = 0 }) {
  if (!env?.DB) return;
  const day = today();
  const known = OUTCOMES.includes(outcome) ? outcome : "error";
  try {
    await env.DB.prepare(
      `INSERT INTO ai_usage (day, kind, provider, outcome, count, neurons, micro_usd) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6)
       ON CONFLICT (day, kind, provider, outcome) DO UPDATE SET count = count + 1, neurons = neurons + ?5, micro_usd = micro_usd + ?6`,
    )
      .bind(day, kind, provider, known, neurons, Math.ceil(usd * 1e6))
      .run();
  } catch (error) {
    console.error("recordUsage", error?.message);
  }
}

// 每天最多花多少美元（OPENAI_DAILY_USD，預設 0.5，最多 20；寫錯就用預設的）。
export function dailyLimit(env) {
  // 0 就是完全不花錢；wrangler.jsonc 裡可能寫成數字 0，也可能是文字 "0"。
  const raw = String(env?.OPENAI_DAILY_USD ?? "").trim();
  const value = raw ? Number(raw) : NaN;
  return value >= 0 && value <= 20 ? value : 0.5;
}

// 送出之前先保留 usd；同一句 SQL 裡檢查加上去會不會超過，所以同時很多人也不會超過。
// 回傳 { settle(實際花費) }，或 null（超過上限，或查不到）。
export async function reserve(env, usd) {
  if (!env?.DB) return null;
  const day = today();
  const hold = Math.ceil(usd * 1e6);
  const limit = Math.floor(dailyLimit(env) * 1e6);
  if (hold > limit) return null;
  try {
    const { meta } = await env.DB.prepare(
      `INSERT INTO ai_budget (day, micro_usd) VALUES (?1, ?2)
       ON CONFLICT (day) DO UPDATE SET micro_usd = micro_usd + ?2 WHERE micro_usd + ?2 <= ?3`,
    )
      .bind(day, hold, limit)
      .run();
    if (meta.changes !== 1) return null;
  } catch (error) {
    console.error("reserve", error?.message);
    return null;
  }
  return {
    async settle(actual) {
      const change = Math.ceil(actual * 1e6) - hold;
      await env.DB.prepare("UPDATE ai_budget SET micro_usd = MAX(0, micro_usd + ?2) WHERE day = ?1")
        .bind(day, change)
        .run()
        .catch((error) => console.error("settle", error?.message));
    },
  };
}

// 紀錄頁要的資料：最近 days 天，新的在前面。順便刪掉太舊的。
export async function readUsage(env, days = 14) {
  const since = today(Date.now() - (days - 1) * 86_400_000);
  const [{ results }, budget] = await Promise.all([
    env.DB.prepare("SELECT day, kind, provider, outcome, count, neurons, micro_usd FROM ai_usage WHERE day >= ? ORDER BY day DESC").bind(since).all(),
    env.DB.prepare("SELECT micro_usd FROM ai_budget WHERE day = ?").bind(today()).first(),
    env.DB.prepare("DELETE FROM ai_usage WHERE day < ?").bind(today(Date.now() - DAYS_KEPT * 86_400_000)).run(),
  ]);
  return { rows: results, spentToday: (budget?.micro_usd ?? 0) / 1e6, limit: dailyLimit(env) };
}
