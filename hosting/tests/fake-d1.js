// 測試用：在記憶體裡的 D1（node:sqlite），只做用得到的那幾個方法。migrations 是真的那幾份，batch 是真的交易。
// 需要整個 Worker 跑起來的檢查還是在 hosting／photos／edit.test.js 用 wrangler 做；這裡是為了能換上假的 AI、快速試很多種照片。
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { deflateSync } from "node:zlib";

const folder = new URL("../migrations/", import.meta.url);
export function fakeDB() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of readdirSync(folder).sort()) db.exec(readFileSync(new URL(file, folder), "utf8"));
  const plain = (value) => (value === undefined ? null : value);
  const prepared = (sql, args = []) => ({
    bind: (...next) => prepared(sql, next.map(plain)),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    go: () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return {
    raw: db,
    prepare: (sql) => prepared(sql),
    batch: async (list) => {
      db.exec("BEGIN");
      try {
        const out = list.map((statement) => statement.go());
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes) => {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};
// 一張真的 PNG。noise：亂數的位元組（壓不小，用來湊大小）。alpha：有透明的那種。extra：多夾帶的一段文字。
export function png(width, height, { color = [200, 120, 40], alpha = false, noise = false, extra = "" } = {}) {
  const channels = alpha ? 4 : 3;
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * channels + 1) * height);
  let state = 7;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width * channels; x += 1) {
      if (noise) state = (Math.imul(state, 1103515245) + 12345) >>> 0;
      rows[y * (width * channels + 1) + 1 + x] = noise ? state >>> 16 : (color[x % channels] ?? 255);
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    ...(extra ? [chunk("tEXt", Buffer.from(`Comment\0${extra}`))] : []),
    chunk("IDAT", deflateSync(rows, { level: noise ? 0 : 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
