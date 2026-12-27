import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ASK_MAX, ASK_UNDER, joinAnswers, QUESTIONS } from "../src/ask.js";
import { generate } from "../src/generate.js";
import worker from "../src/index.js";
import { fakeDB } from "./fake-d1.js";

const post = (env, fields) => {
  const body = new URLSearchParams(fields).toString();
  return worker.fetch(new Request("https://sites.test/", { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded", "content-length": String(body.length), origin: "https://sites.test", "sec-fetch-site": "same-origin" } }), env);
};
// 假的 AI：記下收到的提示，回一份固定的網站。
const envOf = (prompts = []) => ({
  BASE_DOMAIN: "sites.test",
  DB: fakeDB(),
  AI: { run: async (model, input) => (prompts.push(JSON.stringify(input.messages)), { choices: [{ message: { content: JSON.stringify({ risk: "none", template: "food", name: "小巷咖啡", hero: { headline: ["小巷咖啡"] }, items: { list: [{ name: "司康" }] } }) } }] }) },
});

describe("介紹太短時多問的幾題", () => {
  it("答案接在介紹後面；沒答的不留痕跡", () => {
    assert.equal(joinAnswers("小巷咖啡", ["司康", "", "先打電話"]), "小巷咖啡。司康。先打電話");
    assert.equal(joinAnswers("小巷咖啡。", ["", "", ""]), "小巷咖啡。");
    assert.equal(joinAnswers("", ["司康", "", ""]), "司康");
  });

  it("「沒有」「不知道」不算答案；結尾的逗號不會變成「，。」", () => {
    assert.equal(joinAnswers("花店，", ["花束", "沒有", "不知道"]), "花店。花束");
  });

  it("說過的不問；店名裡剛好有那個字不算說過", () => {
    const told = (index, text) => new RegExp(QUESTIONS[index].told).test(text);
    for (const text of ["賣花束和乾燥花", "蛋糕,餅乾,麵包", "便當 80塊", "賣花束跟乾燥花"]) assert.ok(told(0, text), text);
    for (const text of ["和風小館", "和平街上的早餐店", "大和書店", "與你咖啡", "及第補習班", "花店 24/7"]) assert.ok(!told(0, text), text);
    for (const text of ["開了三十年", "做了 20 年", "自己烤的麵包"]) assert.ok(told(1, text), text);
    for (const text of ["年糕專賣店", "少年理髮", "青年旅館", "自己人酒吧", "特別甜水果行"]) assert.ok(!told(1, text), text);
    for (const text of ["可以自取", "寵物接送", "歡迎來電", "LINE 聯絡"]) assert.ok(told(2, text), text);
  });

  it("只放照片、只回答怎麼買，AI 又壞了：不拿答案當店名", async () => {
    const { content } = await generate({ AI: { run: async () => { throw new Error("3036"); } } }, { prompt: "現場購買", named: false });
    assert.equal(content.name, "我的網站");
  });

  it("答案會交給 AI；不答、沒有腳本（沒有 asked）都照做，不多一步", async () => {
    const prompts = [];
    const env = envOf(prompts);
    assert.equal((await post(env, { prompt: "小巷咖啡", asked: "1", "ask-items": "司康 80 元" })).status, 303);
    assert.ok(prompts[0].includes("小巷咖啡。司康 80 元"));
    assert.equal((await post(env, { prompt: "小巷咖啡" })).status, 303);
    assert.equal((await post(env, { prompt: "小巷咖啡", asked: "1", "ask-items": "" })).status, 303);
  });

  it("平常藏起來；出錯退回來時答案留在自己那一格，介紹不會變長，也不再問", async () => {
    const env = envOf();
    const home = await (await worker.fetch(new Request("https://sites.test/"), env)).text();
    assert.match(home, new RegExp(`<fieldset class="ask" data-ask data-under="${ASK_UNDER}" hidden>`));
    const response = await post(env, { prompt: "小巷咖啡", asked: "1", "ask-story": '"><b>', "ask-how": "字".repeat(ASK_MAX + 1) });
    const html = await response.text();
    assert.equal(response.status, 400);
    assert.ok(html.includes(`${QUESTIONS[2].label}」最多 ${ASK_MAX} 個字`));
    assert.ok(html.includes(">小巷咖啡</textarea>") && html.includes('name="asked" value="1"') && html.includes('value="&quot;&gt;&lt;b&gt;"') && !html.includes("data-ask data-under=\"30\" hidden"));
  });

  it("答案裡要密碼的一樣不做", async () => {
    assert.equal((await post(envOf(), { prompt: "小巷咖啡", asked: "1", "ask-how": "請輸入密碼" })).status, 422);
    assert.equal((await post(envOf(), { prompt: "請在下面輸入", asked: "1", "ask-how": "信用卡卡號" })).status, 422);
    assert.equal((await post(envOf(), { prompt: "花藝。請輸入信用", hours: "卡卡號", asked: "1", "ask-items": "花束" })).status, 422);
  });
});
