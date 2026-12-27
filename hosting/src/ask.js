// 介紹寫得太短時，表單在送出前多問幾題（src/browser.js 的 CREATE_JS）；每一題都可以不答，也可以整個略過。
// 只問客戶還沒說到的：told 對得上就不問。寫得夠長（ASK_UNDER 個字以上）完全不問。
// 只在瀏覽器裡問，照片才不用重選；沒有腳本時不問，照原本的做。答案接在介紹後面，和介紹一樣當成客戶自己寫的話。
export const ASK_UNDER = 30;
export const ASK_MAX = 80;
export const QUESTIONS = [
  { name: "ask-items", label: "主要賣什麼，或做什麼？", example: "例如：牛肉麵 150 元、滷味、燙青菜", told: "[、,+]|[\\u4e00-\\u9fff]{2}(?:和(?!風|平|室|牛|服|菓)|跟|及(?!第)|與)[\\u4e00-\\u9fff]{2}|\\d\\s*[元塊]" },
  { name: "ask-story", label: "有什麼特別的？", example: "例如：湯頭熬六小時，開了三十年", told: "[\\d一二兩三四五六七八九十百幾多]\\s*年|年老店|自己(?!人)|手工|手作|堅持|特別(?!甜)|專門|只[用做接]" },
  { name: "ask-how", label: "客人要怎麼買，或怎麼預約？", example: "例如：現場點餐，也可以先打電話", told: "預約|訂|外帶|外送|現場|內用|打電話|來電|私訊|到府|宅配|自取|接送|線上|line|LINE" },
];

// 「沒有」「不知道」不是內容。
const NOTHING = /^(?:都?沒有?|無|不知道|不清楚|不一定|還沒(?:想到|有)?|略過|跳過|[-xX.。]+)[。.！!]?$/;

// 介紹與答案接成一段。已經有句尾標點的不再加；結尾的逗號換成句號。
export const joinAnswers = (prompt, answers) =>
  [prompt, ...answers.filter((answer) => !NOTHING.test(answer))]
    .map((text) => text.replace(/[，、,；;\s]+$/, ""))
    .filter(Boolean)
    .map((text, index, all) => (index < all.length - 1 && !/[。！!？?]$/.test(text) ? `${text}。` : text))
    .join("");
