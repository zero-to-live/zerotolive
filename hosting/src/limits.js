export const PROMPT_MAX = 300;
export const BODY_MAX = 16 * 1024;
// 修改網站的表單欄位很多（每個字編碼後最多 12 個位元組，加上欄位名稱），所以上限比一般表單大。
export const EDIT_BODY_MAX = 64 * 1024;
export const CLAIM_DAYS = 365;
export const CONTACT_MAX = 60;
export const EXTRA_MAX = 60;
// 照片。D1 一筆資料最大 2,000,000 位元組，免費的資料庫總共 500 MB，所以上限要守緊：
// - PHOTO_MAX：存進資料庫的一張照片（去掉附加資料之後）最大 1.5 MB。
// - PHOTO_BODY_MAX：上傳的整個請求最大多少（照片本身加上表單的包裝，以及之後會被拿掉的附加資料）。
// - PHOTOS_PER_SITE：一個網站最多存幾張。留著的都算：公開的那一版、上一版、草稿用到的（見 src/versions.js）。
// - PHOTOS_SITE_BYTES：一個網站的照片加起來最多佔多少（6 MB）。和張數一起在寫入的同一句 SQL 裡檢查。
// - PHOTOS_TOTAL_MAX：全部網站的照片加起來最多佔多少，留空間給網站內容本身。滿了就不再收照片。
// - GALLERY_MAX：相簿最多幾張，和 src/content.js 的 photos.gallery 一樣。
export const PHOTO_MAX = 1_500_000;
export const PHOTO_BODY_MAX = PHOTO_MAX + 64 * 1024;
export const PHOTOS_PER_SITE = 12;
export const PHOTOS_SITE_BYTES = 6_000_000;
export const PHOTOS_TOTAL_MAX = 400 * 1000 * 1000;
export const GALLERY_MAX = 6;
// 瀏覽器端的縮圖（/_z/upload.js）：檔案超過 PHOTO_SHRINK_OVER 或長邊超過 PHOTO_SHRINK_SIDE 就先縮小再上傳。
export const PHOTO_SHRINK_OVER = 1_000_000;
export const PHOTO_SHRINK_SIDE = 2000;
// 預覽的網址最多可以用幾個小時。過期後建立者從後台再開一次預覽，會拿到新的網址（見 src/drafts.js）。
export const PREVIEW_HOURS = 48;
// 做完一件事轉回頁面時，那句話的代號放在一個很快就過期的 Cookie 裡（見 src/http.js 的 flashCookie()）。
export const FLASH_SECONDS = 60;
// 生成時一起放照片：Logo 一張、封面一張、其他最多 MORE_MAX 張。
// - CREATE_PHOTO_SIDE／CREATE_PHOTO_BYTES：瀏覽器先縮到長邊這麼多、一張最多這麼大（六張剛好 2.4 MB）。
// - LOGO_SHRINK_SIDE：Logo 的長邊。SMALL_SIDE：給 AI 看的縮小版的長邊（有接 AI 才會送）；SMALL_MAX：一張最多幾個位元組。
// - CREATE_BYTES：這一次全部的照片加起來最多多少（沒有腳本、沒縮小的也算）。CREATE_BODY_MAX：整個請求的上限。
//   解析表單時同一份內容會在記憶體裡放好幾份，寫進 D1 時每個位元組還要轉成文字，（D1 把二進位資料換成數字的清單，大約是原本的二十倍），
//   一個 Worker 只有 128 MB 記憶體，所以比一個網站的上限（6 MB）小很多。照片搬到 R2 之後才可以放寬。
// - CREATE_PARTS_MAX：這份表單最多幾個欄位（文字 5 個、照片 6 張、縮小版 6 張，留一點空間）。拆表單之前先數。
export const MORE_MAX = 4;
export const CREATE_PHOTO_SIDE = 1600;
export const CREATE_PHOTO_BYTES = 400_000;
export const LOGO_SHRINK_SIDE = 640;
export const SMALL_SIDE = 512;
export const SMALL_MAX = 130_000;
export const CREATE_BYTES = 2_400_000;
export const CREATE_PARTS_MAX = 24;
export const CREATE_BODY_MAX = CREATE_BYTES + 6 * SMALL_MAX + 64 * 1024;
// 量照片的結果（隱藏欄位 seen）最多幾個字元。
export const SEEN_MAX = 4000;
