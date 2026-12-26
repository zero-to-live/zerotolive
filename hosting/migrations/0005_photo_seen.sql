-- 瀏覽器量到的照片特徵（主要顏色、明暗、哪裡乾淨……，JSON，格式見 src/seen.js 的 readMeasure()）。
-- 和照片放在一起：照片刪除時跟著消失。沒有量到（沒有腳本、舊的照片）就是 NULL。只用來挑樣子與說明，不會直接放進頁面。
ALTER TABLE photos ADD COLUMN seen TEXT CHECK (seen IS NULL OR length(seen) <= 1000);
