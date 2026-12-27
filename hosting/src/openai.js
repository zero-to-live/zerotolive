// 備用的 AI：OpenAI。只有設定了 OPENAI_API_KEY（Worker 的 secret，不寫進任何檔案）才會用到，而且只在 Cloudflare 的 AI
// 額度用完、太忙、出錯或寫得不能用時才問。這是照用量付費的，所以文案最多問一次、每張照片最多問一次（最多 7 次），
// 每一次都要先過每日上限。
// 收到的東西和 Cloudflare 的一樣當成不可信的資料，走同樣的檢查。
//
// 2026-12-27 實測 gpt-6-luna：11 種介紹、8 張照片，一個網站的文案約 0.0002 美元，一張照片約 0.0001 美元。
// 價格：https://developers.openai.com/api/docs/pricing

import { reserve } from "./usage.js";

const ENDPOINT = "https://api.openai.com/v1/chat/completions";
const MODEL = "gpt-6-luna";
// 每一百萬 token 的美元：輸入、已快取的輸入、輸出。換模型時一起改。
const PRICE = { "gpt-6-luna": [0.1, 0.01, 0.5] };

export const hasOpenAI = (env) => typeof env?.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY.length > 0;
// OPENAI_MODEL 只能換成價目表裡有的：不知道價格就算不出上限，寧可用原本的。
export const openaiModel = (env) => (Object.hasOwn(PRICE, env?.OPENAI_MODEL ?? "") ? env.OPENAI_MODEL : MODEL);

// 問一次最多會花多少（美元）：先保留這麼多，回來再改成實際的。提示最多約 4,000 個 token，輸出 1,500 個，這裡抓寬一點。
const HOLD = 0.003;

// 圖片只要低解析度就夠認出是什麼，而且價錢固定。
const cheap = (message) => (Array.isArray(message.content) ? { ...message, content: message.content.map((part) => (part.type === "image_url" ? { ...part, image_url: { ...part.image_url, detail: "low" } } : part)) } : message);

// input 是給 Workers AI 的同一份（messages、response_format、max_completion_tokens）。回傳 OpenAI 格式的結果。
// 超過每日上限（src/usage.js）就不送出，丟出 over: true 的錯誤。每一次付費的呼叫都要走這裡。
export async function runOpenAI(env, input, signal) {
  const body = { model: openaiModel(env), messages: input.messages.map(cheap), max_completion_tokens: input.max_completion_tokens, reasoning_effort: "none", store: false };
  // Workers AI 的 schema 直接放在 json_schema 底下；OpenAI 多包一層，還要有名稱。
  const schema = input.response_format?.json_schema;
  if (schema) body.response_format = { type: "json_schema", json_schema: { name: "output", schema, strict: false } };
  const held = await reserve(env, HOLD);
  if (!held) throw Object.assign(new Error("openai daily limit"), { over: true });
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  // 錯誤只留狀態碼：訊息裡可能有金鑰的片段，不寫進紀錄。
  // 被拒絕的不收錢，把保留的還回去；連線斷掉的不知道有沒有收，保留著。
  if (!response.ok) await held.settle(0);
  if (!response.ok) throw Object.assign(new Error(`openai ${response.status}`), { status: response.status });
  const result = await response.json();
  await held.settle(openaiCost(env, result?.usage));
  return result;
}

export function openaiCost(env, usage) {
  const prompt = usage?.prompt_tokens;
  const completion = usage?.completion_tokens;
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
  // 沒有回報用量，或數字不合理：當成用掉保留的全部。
  if (![prompt, completion, cached].every((count) => Number.isInteger(count) && count >= 0) || cached > prompt) return HOLD;
  const [input, reused, output] = PRICE[openaiModel(env)];
  return ((prompt - cached) * input + cached * reused + completion * output) / 1e6;
}
