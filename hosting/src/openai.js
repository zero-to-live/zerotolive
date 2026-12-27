// 備用的 AI：OpenAI。只有設定了 OPENAI_API_KEY（Worker 的 secret，不寫進任何檔案）才會用到，而且只在 Cloudflare 的 AI
// 額度用完、太忙、出錯或寫得不能用時才問。這是照用量付費的，所以一次生成最多問一次（src/ai.js 的 ask()）。
// 收到的東西和 Cloudflare 的一樣當成不可信的資料，走同樣的檢查。
//
// 2026-12-27 實測 gpt-6-luna：11 種介紹、8 張照片，一個網站的文案約 0.0002 美元，一張照片約 0.0001 美元。
// 價格：https://developers.openai.com/api/docs/pricing

const ENDPOINT = "https://api.openai.com/v1/chat/completions";
const MODEL = "gpt-6-luna";
// 每一百萬 token 的美元：輸入、已快取的輸入、輸出。換模型時一起改。
const PRICE = { "gpt-6-luna": [0.1, 0.01, 0.5] };

export const hasOpenAI = (env) => typeof env?.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY.length > 0;
export const openaiModel = (env) => (/^gpt-[a-z0-9.-]{1,40}$/.test(env?.OPENAI_MODEL ?? "") ? env.OPENAI_MODEL : MODEL);

// input 是給 Workers AI 的同一份（messages、response_format、max_completion_tokens）。回傳 OpenAI 格式的結果。
export async function runOpenAI(env, input, signal) {
  const body = { model: openaiModel(env), messages: input.messages, max_completion_tokens: input.max_completion_tokens, reasoning_effort: "none", store: false };
  // Workers AI 的 schema 直接放在 json_schema 底下；OpenAI 多包一層，還要有名稱。
  const schema = input.response_format?.json_schema;
  if (schema) body.response_format = { type: "json_schema", json_schema: { name: "output", schema, strict: false } };
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  // 錯誤只留狀態碼：訊息裡可能有金鑰的片段，不寫進紀錄。
  if (!response.ok) throw Object.assign(new Error(`openai ${response.status}`), { status: response.status });
  return response.json();
}

export function openaiCost(env, usage) {
  const price = PRICE[openaiModel(env)];
  if (!price || !usage) return 0;
  const cached = Number(usage.prompt_tokens_details?.cached_tokens) || 0;
  const [input, reused, output] = price;
  return (((Number(usage.prompt_tokens) || 0) - cached) * input + cached * reused + (Number(usage.completion_tokens) || 0) * output) / 1e6;
}
