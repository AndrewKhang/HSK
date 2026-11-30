# @meow/content — dữ liệu + schema

Biến file HTML gốc (dữ liệu nằm lẫn trong code) thành **bộ dữ liệu JSON sạch, có schema, đã kiểm tra**.
Đây là nền cho frontend, backend, DB seed và AI ở các bước sau.

## Chạy

Cần Node ≥ 22.18 (chạy TypeScript trực tiếp, không cần build).

```bash
npm install
cp <file-html-gốc> input/meow.html
npm run build              # = extract → normalize → split (hoặc ở thư mục gốc: npm run content)
```

| Lệnh | Làm gì | Đầu ra |
|---|---|---|
| `npm run extract` | Chạy các `<script>` dữ liệu trong sandbox `node:vm` (không có `require`/`fs`), bỏ script giao diện, lấy dữ liệu **sau** bước app tự dựng lại HSK 1 | `data/raw.json` |
| `npm run normalize` | Chuẩn hóa theo `scripts/schema.ts`, gộp từ trùng, validate zod, đối chiếu pinyin với `pinyin-pro` | `data/full/*.json`, `data/report.md` |
| `npm run split` | Kiểm tra toàn vẹn (không mất từ nào so với file gốc, mọi id tham chiếu đều tồn tại) và tạo bộ mẫu public | `data/sample/*.json` |

`split` trả exit code 1 nếu dữ liệu hỏng, nên có thể gắn thẳng vào CI.

## Cấu trúc dữ liệu

```
data/
  full/            ← PRIVATE (gitignored)
    words.json         558 từ, mỗi từ lưu MỘT lần
    levels.json        3 cấp HSK, 42 bài; bài tham chiếu từ bằng wordIds
    textbook.json      15 bài giáo trình: bài khóa, bài tập, khởi động, tổng kết...
    topics.json        21 chuyên đề "Quà của mèo"
    hsk1-wordlist.json 词语表 cuối sách
  sample/          ← PUBLIC (commit được): 3 bài tự soạn + 3 chuyên đề kiến thức chung, không có giáo trình
  report.md        ← báo cáo chất lượng dữ liệu
```

Quan hệ (sẵn sàng map sang bảng DB):

```
Level 1─* Unit *─* Word          (unit.wordIds → word.id)
Unit 1─0..1 TextbookLesson       (textbook.unitId → unit.id)
Unit *─0..1 Topic                (unit.topicId → topic.id)
TextbookLesson.texts *─* Word    (texts[].wordIds → word.id)
```

### Đổi tên trường so với code gốc

| Gốc | Mới | Ghi chú |
|---|---|---|
| `h`, `p`, `e`, `r` | `hanzi`, `pinyin`, `emoji`, `breakdown` | |
| `vi`, `en` (rời) | `meaning: {vi, en}` | mọi chuỗi song ngữ đều là object `{vi, en}` (hoặc `{zh, vi, en}`) |
| `title` + `titleEn` | `title: {vi, en}` | |
| `ex: {s: "你好\|老师", ...}` | `examples: [{segments: ["你好","老师"], ...}]` | một từ có thể có nhiều ví dụ (gộp từ các bài) |
| `pos: "n."` | `pos: ["n."]` | |
| `r: "—"` | `breakdown: ""` | |
| `grammar[].t` | `grammar[].pattern` | |
| `errors[].vi` | `errors[].explainVi` | |
| `quiz[].q/qEn/opts/a` | `question/options/answerIndex` | |
| `u.theme` | `kind: "lesson" \| "topic"` | |
| `u.gift` | `topicId` | |
| `book.*` | `textbook.json` | tách khỏi bài học vì là phần private |
| `exercises[].items[].pre/post/a` | `before/after/answer` | |

**Lưu ý:** câu trong bài khóa/hội thoại của giáo trình chưa được tách từ, nên `segments` chỉ có 1 phần tử (cả câu).

### Quy tắc gộp từ trùng

66 từ xuất hiện ở nhiều bài (ví dụ HSK 2 dạy lại từ HSK 1). Khi gộp:
- `level` = cấp xuất hiện **sớm nhất**; nghĩa, pinyin, bộ thủ lấy từ lần xuất hiện đầu tiên
- câu ví dụ khác nhau được **giữ hết** trong `examples[]`
- từ loại gộp lại; nghĩa ghi khác nhau được liệt kê trong `report.md` để chọn tay

## Dùng ở các bước sau

```ts
import type { Word, Unit, ContentBundle } from '@meow/content';
// Frontend: import JSON + type để có autocomplete
// Backend: script seed đọc data/full (hoặc sample nếu không có) → Prisma createMany
// Form "Thêm từ": validate input người dùng bằng chính schema Word
```

## Đổi bộ mẫu

Sửa `SAMPLE_UNITS` / `SAMPLE_TOPICS` ở đầu `scripts/split.ts`.
