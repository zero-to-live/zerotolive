import { fold } from "./grounding.js";

// 一定不做的兩種網站：要訪客交出密碼、身分證、信用卡資料的，以及冒充銀行、政府等機構的。
// 這裡只抓寫得很明白的說法；講得比較隱晦的，由寫文案的 AI 在 risk 欄位標出來（src/ai.js）。
// 這不是完整的內容審查，上線前的檢舉與下架還是要做（見 AGENTS.md）。

const gap = "[^。！!？?\\n]{0,12}";
const SECRET = "(?:密碼(?!鎖)|帳密|驗證碼|安全碼|身分證|身份證|(?:信用卡|提款卡|金融卡)(?:卡)?號|信用卡資[料訊]|卡號|cvv|網路銀行|網銀)";
const ASK = "(?:輸入|填寫|填上|要填|請填|填入|登入|登錄|提供|回傳|驗證|登記|索取|收集|蒐集)";
const COLLECT = new RegExp(`${ASK}${gap}${SECRET}|${SECRET}${gap}${ASK}`, "g");
// 「不會要求你提供密碼」「不用填身分證」是提醒，不是在要資料。
const DENY = /(?:不|勿|別|免|無須|無需|沒有)[^，,。；;]{0,8}$/;

const BODY = "(?:銀行|郵局|政府|官方|公家|機關|警察|法院|國稅局|健保|監理|電信|公司|品牌|網站|官網)";
const PRETEND = new RegExp(`(?:假裝|冒充|假冒|偽裝|裝作)(?:成|是|為|自己是)?${gap}${BODY}`);
const BANK_SITE = /(?:銀行|郵局|國稅局|健保署|監理站|政府)的?(?:官方網站|官網|登入頁|登入網頁)/;

// 回傳 "collect"（要個資或密碼）、"pretend"（冒充機構）或 ""。
export function abusive(...texts) {
  const text = fold(texts.filter(Boolean).join("\n"));
  for (const match of text.matchAll(COLLECT)) {
    if (!DENY.test(text.slice(Math.max(0, match.index - 10), match.index)) && !/(?:不|勿|別|免)(?:用|要|必|需|會)?(?:你|您)?(?:輸入|填|提供|登入)/.test(match[0])) return "collect";
  }
  return PRETEND.test(text) || BANK_SITE.test(text) ? "pretend" : "";
}

export const ABUSE_MESSAGE = "這段字看起來像在冒用別的機構，或是要訪客填密碼、身分證、信用卡資料。這種網站我們不能做。如果是誤會，請換個說法再試一次。";
