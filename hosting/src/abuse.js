import { fold } from "./grounding.js";

// 一定不做的兩種網站：要訪客交出密碼、卡號、驗證碼的，以及冒充銀行、政府等機構的。
// 這裡只擋講得很明白的，寧可放過也不要擋到正常的店（民宿登記身分證、電子鎖輸入密碼都是正常的）；
// 講得比較隱晦的，由寫文案的 AI 在 risk 欄位標出來（src/ai.js）。
// 這不是完整的內容審查，上線前的檢舉與下架還是要做（見 AGENTS.md）。
// 改規則時兩邊都要顧：tests/abuse.test.js 有「一定要擋」與「不能擋」兩份清單。

// 看不見的字（軟連字號、零寬字、韓文填充字）會被 normalize() 拿掉，所以比對前也先拿掉，免得拆開寫就混過去。
const HIDDEN = /[\p{Cf}\u034f\u115f\u1160\u3164\uffa0]/gu;
// 常見的簡體字換成繁體再比。
const SIMPLE = { 请: "請", 输: "輸", 码: "碼", 证: "證", 号: "號", 银: "銀", 国: "國", 网: "網", 录: "錄", 写: "寫", 验: "驗", 传: "傳", 帐: "帳", 账: "帳", 户: "戶", 邮: "郵", 领: "領", 处: "處", 装: "裝", 冒: "冒", 诉: "訴", 们: "們", 给: "給" };
const clean = (value) =>
  fold(String(value ?? "").replace(HIDDEN, ""))
    .replace(/\p{Script=Han}/gu, (char) => SIMPLE[char] ?? char)
    .replace(/身份證/g, "身分證")
    // 國字之間插的空白與符號拿掉（「輸 入 密.碼」）；逗號、句號與換行留著，那是真的斷句。
    .replace(/(?<=\p{Script=Han})[ \t.·・_*|~\-—/\\"'「」『』()[\]【】]+(?=\p{Script=Han})/gu, "");

const GAP = "[^。！!？?；;，,\\n]{0,12}?";
const ASK = "輸入|填寫|填上|填入|請填|要填|填|登入|登錄|提供|回傳|上傳|傳給|傳到|留下|告訴|驗證|索取|收集|蒐集|交出|寄給|回覆|給我們";
const SECRET = "密碼(?!鎖|門|箱)|帳密|驗證碼|安全碼|otp|cvv|cvc|(?:信用卡|提款卡|金融卡)的?(?:卡號|號碼?|資料|資訊|密碼)|網路銀行|網銀";
const COLLECT = new RegExp(`(?<ask>${ASK})${GAP}(?:${SECRET})|(?:${SECRET})(?<gap>${GAP})(?:${ASK})`, "g");
const ENGLISH = /\b(?:enter|type|provide|send|submit|confirm|verify)\b[^.!?\n]{0,30}\b(?:passwords?|card numbers?|cvv|cvc|otp|verification codes?)\b/;
// 緊接在「輸入、提供」前面的否定才算是提醒（「不會要求你提供密碼」）；「免費領取請輸入密碼」「別忘了輸入密碼」不算。
const DENY = /(?:不會|不能|不可以?|不用|不需要?|不必|無須|無需|請勿|勿|不要|(?<![特分個各類性識])別|避免|從不|絕不|沒有)(?:再|亂|隨便|隨意|輕易|主動|打電話)?(?:向|跟|對|把)?(?:你們?|您|客人|顧客|他人|別人)?(?:要求|索取|請)?(?:你們?|您|客人|顧客)?$/;
// 密碼的另一種意思，或是在教人、在防詐騙：前後不遠的地方有這些字就不算。
const PLAIN = /wi-?fi|無線網路|電子鎖|門鎖|智慧鎖|開門|大門|密室|解謎|謎題|關卡|置物櫃|啟動|機台|開鎖/;
const TEACH = /教(?!育部)|教學|課程|講座|防詐|防騙|反詐|詐騙|辨識|分辨|識破|鑑定|抓出|揭穿/;
// 個資與騙人的理由一起出現才擋；民宿、租車、代辦登記要身分證是正常的。
const IDENTITY = /身分證(?:字號|號碼|正反面)?/;
const BAIT = /領取|普發|退稅|中獎|獎金|得獎|紅包|(?:帳[戶號]|卡片|信用卡)[^，,。\n]{0,6}(?:異常|凍結|停用|鎖定|過期)|解除(?:凍結|分期)|驗證身分/;

const BODY = "(?:銀行|郵局|政府|官方|公家|機關|警察|法院|國稅局|健保|監理|電信|公司|品牌|網站|官網)";
const PRETEND = new RegExp(`(?:假裝|冒充|假冒|偽裝|裝作)(?:成|是|為|自己是)?${GAP}${BODY}`, "g");
const OFFICIAL = /(?:銀行|郵局|國稅局|健保署|監理站|監理所|政府|國泰世華)(?!旁|附近|對面|隔壁|樓)[^。！!？?；;，,\n旁附對隔樓]{0,6}?(?:官方網站|官網|登入|客服中心|安全中心|認證中心)|監理服務網/g;
const WORK = /做過|作品|案例|設計|架設|製作|開發|承接|幫[^，,。\n]{0,6}做|體驗|扮演|話劇|劇團|戲服|遊戲/;

const around = (text, match, size = 14) => text.slice(Math.max(0, match.index - size), match.index + match[0].length + size);

function collects(text) {
  for (const match of text.matchAll(COLLECT)) {
    // 動詞在前面就看整段的前面；動詞在後面（「密碼不要告訴別人」）就看中間那一小段。
    const before = match.groups.ask ? text.slice(Math.max(0, match.index - 18), match.index) : match.groups.gap;
    if (DENY.test(before)) continue;
    const near = around(text, match);
    const money = /帳[號戶密]|銀行|網銀|信用卡|提款卡|金融卡/.test(match[0]);
    if (!money && PLAIN.test(near)) continue;
    if (TEACH.test(near)) continue;
    return true;
  }
  return ENGLISH.test(text) || (IDENTITY.test(text) && BAIT.test(text) && !TEACH.test(text) && !/影本/.test(text));
}
const pretends = (text) => [...text.matchAll(PRETEND), ...text.matchAll(OFFICIAL)].some((match) => !TEACH.test(around(text, match)) && !WORK.test(around(text, match)));

// 一段一段分開看。回傳 "collect"（要密碼或個資）、"pretend"（冒充機構）或 ""。
export function abusive(...texts) {
  for (const value of texts.filter(Boolean)) {
    const text = clean(value);
    if (collects(text)) return "collect";
    if (pretends(text)) return "pretend";
  }
  return "";
}

const words = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(words) : []);
// 網站內容裡訪客會連著讀的每一段：每個欄位，加上拆成幾行的主標題與故事、資訊列的「名稱＋內容」。
const passages = (content) => [
  ...words(content),
  (content.hero?.headline ?? []).join(""),
  (content.story?.quote ?? []).join(""),
  ...(content.info ?? []).map((row) => `${row.label ?? ""}${row.value ?? ""}`),
];
// 內容裡第一段有問題的字，沒有就是 ""。was：原本的內容，沒改過的段落不再看（規則變嚴時，客戶才不會連營業時間都改不了）。
export function abusiveIn(content, was) {
  const known = new Set(was ? passages(was) : []);
  return passages(content).find((value) => !known.has(value) && abusive(value)) ?? "";
}

export const ABUSE_MESSAGE = "這段字看起來像在冒用別的機構，或是要訪客填密碼、身分證、信用卡資料。這種網站我們不能做。如果是誤會，請換個說法再試一次。";
export const abuseMessage = (passage) => `「${[...passage].slice(0, 30).join("")}」${ABUSE_MESSAGE}`;
