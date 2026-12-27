// 系統內建的示意照片。只能放「授權允許商用、不必標示出處、可以存放在自己空間」的照片，
// 而且畫面裡不可以有認得出來的人、商標或別家店的招牌。每一張都要記下來源，之後查得到。
// 檔案放在 public/_z/stock/<id>.jpg。清單由人維護，AI 與客戶都只能從這裡選。
// kind: "placeholder" 是還沒換成真照片的暫時色塊，上線前必須全部換掉。
//
// 加一張真照片只要動兩個地方，不必改版面：
// 1. 把 JPEG 放到 public/_z/stock/<id>.jpg：橫式，長邊 1600px 左右，壓到 250 KB 以內（盡量 200 KB 以下），拿掉 EXIF。
//    主體放中間——同一張照片會被裁成直的（第一個畫面、故事）和橫的（手機），四邊都可能被切掉。
// 2. 在這裡加一列（或改掉 placeholder 那一列）：templates（哪些版型可以用，不可以有 portfolio）、
//    alt（照片裡是什麼，一句話）、width／height（檔案實際的像素）、kind: "photo"、source／author／license。
// 瀏覽器會把這些檔案留一個星期（public/_headers），所以換照片時用新的 id 比覆蓋舊檔好。
// 網站上每一張示意照片都會自動帶「示意圖」標籤（src/site-html.js），這裡不用處理。
// 照片都從 Unsplash 下載（每一張的照片頁都標明 Free to use under the Unsplash License，下載日期在 downloaded），
// 縮到 1600px 以內、重新存檔並拿掉附加資料；太長的直式照片裁成 4:5。換照片時 downloaded 也要更新。
// 4. 把代號加進下面 TRADES 那一行（哪些行業會自動用到它）。
export const STOCK = {
  "food-1": { templates: ["food"], alt: "咖啡、可頌和咖啡豆放在木桌上（示意照片）", width: 1600, height: 1069, kind: "photo", source: "https://unsplash.com/photos/croissant-and-coffee-on-a-wooden-table-EbBIpXr8ru0", author: "Inc inductgroup", license: "Unsplash License", downloaded: "2026-12-26" },
  "food-2": { templates: ["food"], alt: "陽光照進來的店內桌椅（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/empty-cafe-tables-and-chairs-bathed-in-warm-light-TEg6yy3cw_o", author: "Sou Jest", license: "Unsplash License", downloaded: "2026-12-26" },
  "food-3": { templates: ["food"], alt: "木頭餐桌上擺著碗盤（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/a-wooden-table-topped-with-white-plates-and-bowls-orI7hd1tNY0", author: "Mélyna Côté", license: "Unsplash License", downloaded: "2026-12-26" },
  "service-1": { templates: ["service"], alt: "明亮整齊的客廳（示意照片）", width: 1600, height: 1280, kind: "photo", source: "https://unsplash.com/photos/modern-living-room-with-minimalist-furniture-and-decor-e0oJLc5FYsg", author: "GoodLifeConstruction", license: "Unsplash License", downloaded: "2026-12-26" },
  "service-2": { templates: ["service"], alt: "清潔噴霧和紙巾（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/clear-spray-bottle-9gzU1mtTzWM", author: "Crystal Chabot", license: "Unsplash License", downloaded: "2026-12-26" },
  "service-3": { templates: ["service"], alt: "桌上的筆記本、鉛筆和盆栽（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/a-notepad-with-a-pen-and-a-potted-plant-vJ8c4BKaqWE", author: "Jen Theodore", license: "Unsplash License", downloaded: "2026-12-26" },
  "noodle-1": { templates: ["food"], alt: "深色桌上的一碗湯麵和筷子（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/a-bowl-of-noodle-soup-with-chopsticks-on-the-side-NFQi_2HUNRI", author: "Kirill Tonkikh", license: "Unsplash License", downloaded: "2026-12-27" },
  "noodle-2": { templates: ["food"], alt: "放了香草和牛肉的一碗湯麵（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/white-ceramic-bowl-with-soup-and-green-leaves-rcHHKG01IPY", author: "Vy Huynh", license: "Unsplash License", downloaded: "2026-12-27" },
  "noodle-3": { templates: ["food"], alt: "木桌上的一碗肉絲拌麵（示意照片）", width: 1303, height: 1600, kind: "photo", source: "https://unsplash.com/photos/a-bowl-of-food-sitting-on-top-of-a-wooden-table-6n-wFe6mcZ8", author: "SJ", license: "Unsplash License", downloaded: "2026-12-27" },
  "rice-1": { templates: ["food"], alt: "木桌上的一碗飯和兩碟辣醬（示意照片）", width: 1600, height: 1068, kind: "photo", source: "https://unsplash.com/photos/a-bowl-of-rice-with-toppings-chili-oil-and-chopsticks-EXfWNPsiu8s", author: "Sergio Mena Ferreira", license: "Unsplash License", downloaded: "2026-12-27" },
  "rice-2": { templates: ["food"], alt: "白盤子上的蔬菜炒飯（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/fried-rice-with-vegetables-on-plate-5Fii0b2wc3I", author: "Zoshua Colah", license: "Unsplash License", downloaded: "2026-12-27" },
  "grill-1": { templates: ["food"], alt: "盤子上的兩支烤雞肉丸串和蛋黃（示意照片）", width: 1600, height: 1236, kind: "photo", source: "https://unsplash.com/photos/two-grilled-chicken-skewers-with-an-egg-yolk-dip-tKJ1T1Vvvnw", author: "HYEWON HWANG", license: "Unsplash License", downloaded: "2026-12-27" },
  "grill-2": { templates: ["food"], alt: "盤子上的兩支烤雞肉串和檸檬（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/two-skewers-of-grilled-chicken-with-lemon-slice-WLJdIA86-k0", author: "Jaz. Mine", license: "Unsplash License", downloaded: "2026-12-27" },
  "drink-1": { templates: ["food"], alt: "兩瓶插著吸管的珍珠奶茶（示意照片）", width: 1600, height: 1063, kind: "photo", source: "https://unsplash.com/photos/two-clear-glass-jars-with-straws-P_wPicZYoPI", author: "Rosalind Chang", license: "Unsplash License", downloaded: "2026-12-27" },
  "drink-2": { templates: ["food"], alt: "四杯加了冰塊的抹茶和咖啡（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/iced-matcha-and-coffee-drinks-FWY3B3JLw2k", author: "Madeline Liu", license: "Unsplash License", downloaded: "2026-12-27" },
  "drink-3": { templates: ["food"], alt: "一杯加了冰塊和萊姆的冰茶（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/clear-drinking-glass-with-tea-kbch-i63YTg", author: "Mae Mu", license: "Unsplash License", downloaded: "2026-12-27" },
  "drink-4": { templates: ["food"], alt: "藍色桌面上的一杯檸檬冰茶（示意照片）", width: 1600, height: 1600, kind: "photo", source: "https://unsplash.com/photos/beverage-with-lemon-WKCjwrtjhVg", author: "Julia D'Alkmin", license: "Unsplash License", downloaded: "2026-12-27" },
  "bread-1": { templates: ["food"], alt: "深色桌上的雜糧麵包和麥穗（示意照片）", width: 1280, height: 852, kind: "photo", source: "https://unsplash.com/photos/rustic-bread-loaves-with-wheat-stalks-rsWZ-P9FbQ4", author: "Wesual Click", license: "Unsplash License", downloaded: "2026-12-27" },
  "bread-2": { templates: ["food"], alt: "木板上的一顆酸種麵包（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/a-rustic-loaf-of-sourdough-bread-on-a-wooden-board-guFjW-4kjCc", author: "Diego Arenas de Rodrigo", license: "Unsplash License", downloaded: "2026-12-27" },
  "bread-3": { templates: ["food"], alt: "切成片的麵包排成一列（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/sliced-breads-on-white-surface-WHJTaLqonkU", author: "Louise Lyshøj", license: "Unsplash License", downloaded: "2026-12-27" },
  "cake-1": { templates: ["food"], alt: "淋上巧克力的白色蛋糕（示意照片）", width: 1600, height: 1237, kind: "photo", source: "https://unsplash.com/photos/white-cake-with-chocolate-syrup-on-white-ceramic-plate-vdx5hPQhXFk", author: "American Heritage Chocolate", license: "Unsplash License", downloaded: "2026-12-27" },
  "cake-2": { templates: ["food"], alt: "放了草莓和小花的蛋糕（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/baked-strawberry-cake-8LtrMQfeDkQ", author: "Jasmine Bartel", license: "Unsplash License", downloaded: "2026-12-27" },
  "cake-3": { templates: ["food"], alt: "放了莓果的粉紅色小蛋糕（示意照片）", width: 1600, height: 1177, kind: "photo", source: "https://unsplash.com/photos/three-square-pastry-with-strawberries-on-top-platter-QX814A1w3j4", author: "Gaby Dyson", license: "Unsplash License", downloaded: "2026-12-27" },
  "cake-4": { templates: ["food"], alt: "一片放了草莓的巧克力蛋糕（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/a-piece-of-chocolate-cake-on-a-plate-with-strawberries-soNz9KMcCD8", author: "Sangeeth N", license: "Unsplash License", downloaded: "2026-12-27" },
  "flower-1": { templates: ["service"], alt: "白紙包起來的粉紅玫瑰花束（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/QLuleNy8LMM", author: "jessie daniella", license: "Unsplash License", downloaded: "2026-12-27" },
  "flower-2": { templates: ["service"], alt: "玻璃瓶裡的粉紅鬱金香（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/NFj6pEUdmpY", author: "Uljana Borodina", license: "Unsplash License", downloaded: "2026-12-27" },
  "salon-1": { templates: ["service"], alt: "有圓鏡和黑色椅子的美髮店（示意照片）", width: 1600, height: 1068, kind: "photo", source: "https://unsplash.com/photos/modern-hair-salon-with-black-chairs-LGXN4OSQSa4", author: "Benyamin Bohlouli", license: "Unsplash License", downloaded: "2026-12-27" },
  "salon-2": { templates: ["service"], alt: "黑白照片：美髮店裡的椅子和拱形鏡子（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/a-modern-hair-salon-interior-with-stylish-chairs-and-mirrors-_Fy7Kq0w6OI", author: "Barney Goodman", license: "Unsplash License", downloaded: "2026-12-27" },
  "nail-1": { templates: ["service"], alt: "白色桌面上的六瓶指甲油（示意照片）", width: 1600, height: 1176, kind: "photo", source: "https://unsplash.com/photos/a-group-of-five-different-colored-nail-polishes-sp6wzdYJ7QQ", author: "Maria Lupan", license: "Unsplash License", downloaded: "2026-12-27" },
  "nail-2": { templates: ["service"], alt: "白桌上的幾瓶指甲油（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/pink-and-black-nail-polish-bottles-S6crviGv5wY", author: "pure julia", license: "Unsplash License", downloaded: "2026-12-27" },
  "spa-1": { templates: ["service"], alt: "毛巾、白色瓶子和鬱金香（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/white-plastic-pump-bottle-beside-pink-tulips-and-gray-towel-VxAwTeiqDao", author: "Camille Brodard", license: "Unsplash License", downloaded: "2026-12-27" },
  "spa-2": { templates: ["service"], alt: "擴香瓶、毛巾和點著的蠟燭（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/reed-diffuser-with-candles-and-towel-W7AyAs7azHc", author: "Mediamodifier", license: "Unsplash License", downloaded: "2026-12-27" },
  "move-1": { templates: ["service"], alt: "疊在牆邊的紙箱（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/cardboard-boxes-against-brown-background-DevJkLB3hWE", author: "Kadarius Seegars", license: "Unsplash License", downloaded: "2026-12-27" },
  "move-2": { templates: ["service"], alt: "打開的紙箱排在一起（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/a-lot-of-brown-boxes-that-are-open-gthSas4oYC0", author: "Luke Heibert", license: "Unsplash License", downloaded: "2026-12-27" },
  "tool-1": { templates: ["service"], alt: "木板上的鐵鎚、鉗子和捲尺（示意照片）", width: 1600, height: 1038, kind: "photo", source: "https://unsplash.com/photos/assorted-type-carpentry-tools-on-brown-surface-Rf9eElW3Qxo", author: "Louis Hansel", license: "Unsplash License", downloaded: "2026-12-27" },
  "tool-2": { templates: ["service"], alt: "掛滿手工具的工具牆（示意照片）", width: 1600, height: 1067, kind: "photo", source: "https://unsplash.com/photos/assorted-handheld-tools-in-tool-rack-t5YUoHW6zRo", author: "Barn Images", license: "Unsplash License", downloaded: "2026-12-27" },
  "yoga-1": { templates: ["service"], alt: "靠在牆邊的兩捲瑜珈墊（示意照片）", width: 1280, height: 1600, kind: "photo", source: "https://unsplash.com/photos/YmaOkRjoBVc", author: "Tuaans", license: "Unsplash License", downloaded: "2026-12-27" },
  "yoga-2": { templates: ["service"], alt: "放在編織籃裡的瑜珈墊和盆栽（示意照片）", width: 1024, height: 1280, kind: "photo", source: "https://unsplash.com/photos/ZySBZ2_XS2A", author: "Margaret Young", license: "Unsplash License", downloaded: "2026-12-27" },
};

// 哪一行用哪幾張：看客戶寫的那段話裡「最先」提到哪一行。都沒提到就用 GENERAL——不確定是哪一行時，
// 只放看不出行業的照片（賣寵物用品的店不該出現客廳和清潔劑）。
const TRADES = {
  food: [
    [/咖啡|早午餐|早餐|下午茶/, ["food-1", "food-2", "food-3"]],
    [/麵包|吐司|酸種|貝果/, ["bread-1", "bread-2", "bread-3"]],
    [/蛋糕|甜點|甜品|布丁|泡芙|千層|司康/, ["cake-1", "cake-2", "cake-3", "cake-4"]],
    [/奶茶|珍珠|手搖|飲料|茶飲|果汁|冰茶|紅茶|綠茶|青茶/, ["drink-1", "drink-4", "drink-2", "drink-3"]],
    [/串燒|燒烤|烤肉|烤雞|雞肉串|燒鳥|居酒屋/, ["grill-1", "grill-2"]],
    [/麵(?!包|粉|團)|河粉|米粉|冬粉/, ["noodle-1", "noodle-2", "noodle-3"]],
    [/飯(?!店)|便當|熱炒|快炒|小炒|餐盒/, ["rice-1", "rice-2"]],
  ],
  service: [
    [/清潔|打掃|家事|收納/, ["service-1", "service-2"]],
    [/花店|花藝|花束|捧花|鮮花|盆花/, ["flower-1", "flower-2"]],
    [/美甲|指甲|凝膠/, ["nail-1", "nail-2"]],
    [/美髮|髮廊|理髮|剪髮|染髮|燙髮|髮型/, ["salon-1", "salon-2"]],
    [/按摩|(?<!寵物)美容|芳療|護膚|做臉|美體|spa/i, ["spa-1", "spa-2"]],
    [/搬家|搬運/, ["move-2", "move-1"]],
    [/維修|修理|修繕|水電|木工|裝潢|油漆|抓漏|機車|汽車|修車|車行|保養廠|輪胎|補胎|五金/, ["tool-1", "tool-2"]],
    [/瑜珈|瑜伽|皮拉提斯/, ["yoga-1", "yoga-2"]],
  ],
};
const GENERAL = { food: ["food-3", "food-2"], service: ["service-3"] };

// 會自動放上網站的每一張（給測試核對：都要在清單上、版型要對）。
export const stockIds = () =>
  Object.keys(TRADES).flatMap((template) => [...TRADES[template].flatMap(([, ids]) => ids), ...GENERAL[template]].map((id) => ({ template, id })));

// 封面與故事各放哪一張：{ hero, story }，值是 "stock:<代號>" 或空字串。同一段話永遠得到同樣的兩張，
// 同一行的不同店家會分到不同張（pick 是由那段話算出來的數字）。
// 封面常常被裁成橫的，所以優先用橫式（或正方形）的照片；故事用剩下的。
export function stockFor(template, words, pick = 0) {
  if (!Object.hasOwn(TRADES, template)) return { hero: "", story: "" };
  let first = { at: Infinity, ids: GENERAL[template] };
  for (const [match, ids] of TRADES[template]) {
    const at = String(words ?? "").search(match);
    if (at >= 0 && at < first.at) first = { at, ids };
  }
  const wide = first.ids.filter((id) => STOCK[id].width >= STOCK[id].height);
  const heroes = wide.length ? wide : first.ids;
  const hero = heroes[pick % heroes.length];
  const rest = first.ids.filter((id) => id !== hero);
  const story = rest.length ? rest[Math.floor(pick / heroes.length) % rest.length] : "";
  return { hero: `stock:${hero}`, story: story && `stock:${story}` };
}
