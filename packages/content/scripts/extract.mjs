// Bước 1a: trích dữ liệu thô từ file HTML gốc.
// Chạy các <script> chứa dữ liệu trong một sandbox node:vm (chỉ có object `window`,
// không có require/process/fs), bỏ qua script giao diện cuối cùng.
// Kết quả: content/raw.json — đúng y những gì app gốc có trong bộ nhớ sau khi load.
//
// Dùng: node scripts/extract.mjs <đường-dẫn-file-html> [thư-mục-ra]

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const [, , input, outDir = 'data'] = process.argv;
if (!input) {
  console.error('Usage: node scripts/extract.mjs <meow.html> [outDir]');
  process.exit(1);
}

const html = fs.readFileSync(input, 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

// Script giao diện là script có `const app=$('#app')` — không phải dữ liệu.
const isAppScript = (s) => s.includes("const app=$('#app')");
const dataScripts = scripts.filter((s) => !isAppScript(s));
console.log(`Tìm thấy ${scripts.length} script, trong đó ${dataScripts.length} script dữ liệu.`);

const sandbox = {};
sandbox.window = sandbox; // các script ghi vào window.X → nằm trên global của sandbox
const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });

dataScripts.forEach((code, i) => {
  try {
    vm.runInContext(code, ctx, { timeout: 5000, filename: `data-script-${i + 1}.js` });
  } catch (e) {
    console.error(`Lỗi khi chạy script dữ liệu #${i + 1}: ${e.message}`);
    process.exit(1);
  }
});

// GIFTS gốc = mục Pinyin (khai báo trong script giao diện) + GIFTS_A + GIFTS_B.
const PINYIN_GIFT = {
  id: 'pinyin', icon: '🔤', c: 'yellow', zh: '汉语拼音', vi: 'Pinyin', en: 'Pinyin',
  intro: {
    vi: 'Bảng phát âm: thanh mẫu, vận mẫu và bốn thanh điệu. Chạm để nghe từng âm.',
    en: 'Initials, finals and the four tones. Tap to hear each sound.',
  },
  groups: [], tips: [], link: 'pinyin',
};

const raw = JSON.parse(JSON.stringify({
  levels: [1, 2, 3].map((n) => sandbox.HSK[n]),
  gifts: [PINYIN_GIFT, ...(sandbox.GIFTS_A || []), ...(sandbox.GIFTS_B || [])],
  hsk1Table: sandbox.HSK1_TABLE || null,
}));

fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'raw.json');
fs.writeFileSync(out, JSON.stringify(raw, null, 1));

const count = (lv) => lv.units.reduce((a, u) => a + u.words.length, 0);
raw.levels.forEach((lv) => console.log(`  ${lv.name}: ${lv.units.length} bài, ${count(lv)} từ`));
console.log(`  Chuyên đề (gifts): ${raw.gifts.length}`);
console.log(`Đã ghi ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
