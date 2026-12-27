-- AI 每天用了幾次、結果如何、花了多少（給站長的紀錄頁看）。只有次數與花費，沒有客戶寫的字，也沒有網站名稱。
-- day 是台北時間的日期。provider：cloudflare、openai。outcome：ok、quota、busy、invalid、model、error、over（超過每日上限，沒有送出）。
CREATE TABLE ai_usage (
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'picture')),
  provider TEXT NOT NULL CHECK (provider IN ('cloudflare', 'openai')),
  outcome TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0,
  micro_usd INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, provider, outcome)
);
-- 付費的 AI 當天已經花掉（含正在問、先保留）的金額，單位是百萬分之一美元。送出之前先在這裡保留，超過上限就不送。
CREATE TABLE ai_budget (
  day TEXT PRIMARY KEY,
  micro_usd INTEGER NOT NULL DEFAULT 0
);
