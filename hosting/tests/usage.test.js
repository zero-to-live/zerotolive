import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { generate } from "../src/generate.js";
import worker from "../src/index.js";
import { openaiCost, openaiModel } from "../src/openai.js";
import { dailyLimit, readUsage, reserve, today } from "../src/usage.js";
import { readPictures } from "../src/vision.js";
import { fakeDB, png } from "./fake-d1.js";

const HOME = "https://sites.test";
const KEY = "test-key-not-real";
const PASSWORD = "a-long-test-password-1234";
const PROMPT = "阿明雞排，在逢甲夜市賣雞排和甜不辣";
const SITE = JSON.stringify({ risk: "none", template: "food", name: "阿明雞排", hero: { headline: ["阿明雞排"] }, items: { list: [{ name: "雞排" }] } });
const chat = (content) => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 2000, completion_tokens: 400 } });
const down = { run: async () => { throw new Error("3036: used up your daily free allocation"); } };
const fine = { run: async () => chat(SITE) };

const real = globalThis.fetch;
let asked = 0;
let answer;
beforeEach(() => {
  asked = 0;
  answer = () => Response.json(chat(SITE));
  globalThis.fetch = async () => { asked += 1; return answer(); };
});
afterEach(() => { globalThis.fetch = real; });

describe("GPT 的每日上限", () => {
  it("同時很多人也不會超過；到了上限就不送出，網站照做", async () => {
    const env = { AI: down, DB: fakeDB(), OPENAI_API_KEY: KEY, OPENAI_DAILY_USD: "0.01" };
    const results = await Promise.all(Array.from({ length: 30 }, () => generate(env, { prompt: PROMPT })));
    assert.ok(asked >= 1 && asked < 30, `送出 ${asked} 次`);
    for (const result of results) assert.ok(result.content);
    const { spentToday } = await readUsage(env);
    assert.ok(spentToday <= 0.01, String(spentToday));
    assert.ok((await readUsage(env)).rows.some((row) => row.outcome === "over"));
  });

  it("上限是 0、沒有資料庫：一次都不送；上限寫錯用預設的", async () => {
    await generate({ AI: down, DB: fakeDB(), OPENAI_API_KEY: KEY, OPENAI_DAILY_USD: "0" }, { prompt: PROMPT });
    await generate({ AI: down, OPENAI_API_KEY: KEY }, { prompt: PROMPT });
    assert.equal(asked, 0);
    for (const value of [undefined, "", "abc", "-1", "999"]) assert.equal(dailyLimit({ OPENAI_DAILY_USD: value }), 0.5);
  });

  it("數字 0 也是不花；沒有價格的模型不用；奇怪的用量當成花掉保留的全部", () => {
    assert.equal(dailyLimit({ OPENAI_DAILY_USD: 0 }), 0);
    assert.equal(openaiModel({ OPENAI_MODEL: "gpt-6-pro" }), "gpt-6-luna");
    assert.equal(openaiModel({ OPENAI_MODEL: "constructor" }), "gpt-6-luna");
    for (const usage of [undefined, {}, { prompt_tokens: -5, completion_tokens: 1 }, { prompt_tokens: 5, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 9 } }]) assert.equal(openaiCost({}, usage), 0.003);
  });

  it("用實際花費結算；被拒絕的把保留的還回去；連線斷掉的留著", async () => {
    const env = { AI: down, DB: fakeDB(), OPENAI_API_KEY: KEY };
    await generate(env, { prompt: PROMPT });
    assert.equal((await readUsage(env)).spentToday, 0.0004);
    answer = () => new Response("{}", { status: 429 });
    await generate(env, { prompt: PROMPT });
    assert.equal((await readUsage(env)).spentToday, 0.0004);
    answer = () => { throw new Error("socket hang up"); };
    await generate(env, { prompt: PROMPT });
    assert.equal((await readUsage(env)).spentToday, 0.0034);
    assert.ok(await reserve(env, 0.1));
  });
});

describe("紀錄頁", () => {
  const get = (env, headers = {}) => worker.fetch(new Request(`${HOME}/admin/ai`, { headers }), env);
  const login = (env, key, headers = {}) => {
    const body = new URLSearchParams({ key }).toString();
    return worker.fetch(new Request(`${HOME}/admin/ai/login`, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded", "content-length": String(body.length), origin: HOME, "sec-fetch-site": "same-origin", ...headers } }), env);
  };
  const envOf = (extra) => ({ BASE_DOMAIN: "sites.test", DB: fakeDB(), ADMIN_KEY: PASSWORD, ...extra });

  it("沒設密碼或太短：404；密碼不對、別的網站送來的、偽造或過期的 Cookie 都進不去", async () => {
    for (const ADMIN_KEY of [undefined, "", "short"]) assert.equal((await get(envOf({ ADMIN_KEY }))).status, 404);
    const env = envOf();
    assert.ok((await (await get(env)).text()).includes("站長密碼"));
    assert.equal((await login(env, "wrong")).status, 403);
    assert.equal((await login(env, PASSWORD, { "sec-fetch-site": "same-site" })).status, 403);
    for (const value of [`${Date.now() + 1e6}.${"0".repeat(64)}`, "1", `${Date.now() - 1}.${"a".repeat(64)}`]) {
      assert.ok((await (await get(env, { cookie: `__Host-admin=${value}` })).text()).includes("站長密碼"));
    }
    // 客戶的子網域沒有這一頁。
    assert.equal((await worker.fetch(new Request("https://site-abcdefgh.sites.test/admin/ai"), env)).status, 404);
  });

  it("登入後看得到次數、換手的原因與花費；沒有客戶寫的字；換密碼就登出", async () => {
    const env = envOf({ AI: fine, OPENAI_API_KEY: KEY });
    await generate(env, { prompt: PROMPT });
    await generate({ ...env, AI: down }, { prompt: PROMPT });
    answer = () => Response.json(chat(JSON.stringify({ type: "商品", trade: "小吃店", mood: "明亮", nouns: [], text: false, face: false })));
    const shots = [{ small: { type: "image/png", bytes: new Uint8Array(png(20, 20)) } }];
    await readPictures({ ...env, AI: down }, shots);
    assert.equal(shots[0].vision.type, "商品");
    const response = await login(env, PASSWORD);
    assert.equal(response.status, 303);
    const set = response.headers.get("set-cookie");
    assert.match(set, /^__Host-admin=.+; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200$/);
    assert.ok(!set.includes(PASSWORD));
    const cookie = set.split(";")[0];
    const html = await (await get(env, { cookie })).text();
    assert.ok(html.includes(`<th scope="row">${today()}</th><td>3 次</td><td>2 次</td>`), html);
    assert.ok(html.includes("Cloudflare：免費額度用完，2 次") && html.includes("今天 Cloudflare 有 2 次沒成功"));
    assert.doesNotMatch(html, /阿明|雞排|test-key/);
    assert.ok((await (await get({ ...env, ADMIN_KEY: `${PASSWORD}-new` }, { cookie })).text()).includes("站長密碼"));
  });
});
