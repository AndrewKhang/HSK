# 🐱 Meow Meow — Học tiếng Trung theo HSK 3.0
 
Web học tiếng Trung cho người Việt, dùng nội bộ trong gia đình và bạn bè. Mỗi người một tài khoản (đăng ký bằng
mã mời), tiến độ lưu trên server nên học trên điện thoại hay máy tính đều liền mạch.
 
Phát triển từ bản HTML một file do chị mình viết, chuyển sang monorepo TypeScript: React + Fastify + PostgreSQL.
 
## Tính năng
 
- **HSK 1–3**: 558 từ vựng (có phân tích bộ thủ, câu ví dụ, phát âm), ngữ pháp, lỗi hay gặp, hội thoại
- **16 dạng luyện tập**: nối từ, điền từ, sửa lỗi, ghép câu, nghe, thanh điệu, gõ chữ, nghe và gõ, ngữ pháp, hội thoại…
- **Kiểm tra có chấm sao** (≥60% ★, ≥80% ★★, ≥90% ★★★): cuối bài, cả cấp độ, **bài test tổng HSK 3.0** (30 câu)
- **Thêm từ của bạn**: tự thêm từ vựng / ngữ pháp vào bài có sẵn hoặc bài riêng "⭐ Từ của tôi", nhập hàng loạt
  (dán từ Excel), gợi ý pinyin tự động. Từ thêm vào được dùng ngay trong học, luyện tập và kiểm tra
- **Tiến độ và XP** theo từng tài khoản; trang **Admin** tạo mã mời, xem tiến độ thành viên
- Giao diện **Việt / Anh** (cả thông báo lỗi), chạy tốt trên điện thoại
 
## Kiến trúc
 
```
packages/
  content/  @meow/content  Dữ liệu bài học (JSON) + schema zod. Script tách dữ liệu từ bản HTML gốc
  core/     @meow/core     Logic thuần TS: tạo câu hỏi, ghép đề, chấm điểm, luật XP/sao,
                           schema "thêm từ" — dùng chung web & API
apps/
  api/      @meow/api      Fastify + Drizzle ORM + PostgreSQL: đăng nhập, nội dung, tiến độ, từ riêng, quản trị
  web/      @meow/web      React 19 + Vite + React Router + TanStack Query
```
 
```
                     ┌──────── @meow/core (câu hỏi, chấm điểm, XP/sao, schema từ riêng) ────────┐
                     ▼                                                                           ▼
Trình duyệt ── React (apps/web) ──/api──► Fastify (apps/api) ──► PostgreSQL ◄── seed ── @meow/content (JSON)
```
 
Production chạy **một container**: Fastify vừa phục vụ API vừa phục vụ giao diện đã build, cạnh một container Postgres.
 
### Một số quyết định thiết kế
 
| Quyết định | Lý do |
|---|---|
| Logic quiz nằm trong `core`, không phụ thuộc UI | Test được; server dùng **cùng hàm** để tính XP/sao, nên client không tự cộng điểm được |
| Tiến độ ghi theo **hành động** (đã xem từ, làm xong bài), không ghi đè cả cục | Học trên 2 thiết bị cùng lúc không xóa mất tiến độ của nhau |
| Từ riêng của người dùng được **ghép vào bài ở phía client** | API nội dung chung giống nhau cho mọi người → vẫn cache được bằng ETag |
| Schema "thêm từ" (zod) đặt trong `core` | Web báo lỗi ngay trên form, API validate lại đúng luật đó trước khi lưu |
| API trả **mã lỗi ổn định** (`error: 'wrong_password'`…), web tự dịch | API không phụ thuộc ngôn ngữ; đổi VI/EN là thông báo lỗi đổi theo |
| Session bằng cookie `httpOnly`, DB chỉ lưu **SHA-256 của token** | JavaScript không đọc được token; lộ DB cũng không dùng được session |
| Mật khẩu: `scrypt` có sẵn trong Node | Không cần thư viện native; lưu tham số trong hash để sau này tăng độ khó |
| Đăng ký bằng **mã mời** dùng một lần (khóa `FOR UPDATE`) | Web nội bộ; hai người dùng cùng một mã cùng lúc thì chỉ một người thành công |
| Drizzle ORM (không dùng Prisma) | Thuần TypeScript, không có binary engine; migration ra file SQL đọc được |
| Nội dung tự nạp khi khởi động nếu **hash thay đổi** | Deploy nội dung mới là tự cập nhật; không xóa từ cũ mà tiến độ đang tham chiếu |
| Node ≥ 22.18 chạy `.ts` trực tiếp | API không cần bước build; image nhỏ, ít cấu hình |
 
## Chạy khi phát triển
 
Cần Node ≥ 22.18 và PostgreSQL (cài sẵn, hoặc `docker compose up -d db`).
 
```bash
npm install
cp apps/api/.env.example apps/api/.env      # sửa DATABASE_URL, vd: postgres://postgres:MATKHAU@localhost:5432/meow
npm run dev:api     # http://localhost:3000 — lần đầu in ra "Mã mời ADMIN đầu tiên: XXXXXXXXXX"
npm run dev:web     # http://localhost:5173 (terminal khác) — mở /register?code=XXXXXXXXXX để tạo admin
```
 
Server tự chạy migration và nạp nội dung mỗi lần khởi động.
 
| Lệnh | |
|---|---|
| `npm run check` | typecheck + test + build (giống CI) |
| `npm run test:core` | test logic học (không cần database) |
| `npm run test:api` | test API với Postgres thật — cần DB riêng, mặc định `postgres://postgres@localhost:5432/meow_test`, đổi bằng `TEST_DATABASE_URL` |
| `npm run content` | tạo lại dữ liệu từ file HTML gốc (`packages/content/input/meow.html`) |
| `npm run invite -w @meow/api -- --note "Mẹ" --days 7` | tạo mã mời từ dòng lệnh (`--admin` cho quyền admin) |
| `npm run db:generate -w @meow/api -- --name ten_thay_doi` | sinh migration SQL sau khi sửa `apps/api/src/db/schema.ts` |
 
Trên Windows (PowerShell), chạy test API:
```powershell
$env:TEST_DATABASE_URL="postgres://postgres:MATKHAU@localhost:5432/meow_test"; npm run test:api
```
 
Repo public chỉ có **bộ dữ liệu mẫu** (`packages/content/data/sample`). Bộ đầy đủ có nội dung giáo trình
nên không commit. Server tự dùng bộ đầy đủ nếu có, không thì bộ mẫu (hoặc chỉ định bằng `CONTENT_DIR`).
 
## Triển khai (Docker Compose)
 
```bash
cp .env.example .env            # đặt DB_PASSWORD
docker compose up -d --build
docker compose logs app | grep "Mã mời ADMIN"   # lần đầu: mở link này để tạo tài khoản admin
```
 
Rồi vào trang **🛠 Admin** để tạo mã mời cho từng người (chép link gửi qua Zalo/Messenger).
 
**HTTPS:** cookie đăng nhập mặc định chỉ gửi qua HTTPS (`COOKIE_SECURE=true`). Đặt sau một reverse proxy, ví dụ Caddy
(tự xin chứng chỉ Let's Encrypt):
 
```
meow.ten-mien-cua-ban.vn {
    reverse_proxy localhost:3000
}
```
 
Hoặc dùng Cloudflare Tunnel / Tailscale nếu không muốn mở cổng ra Internet. Thử nhanh trong mạng LAN qua
`http://IP:3000` thì đặt `COOKIE_SECURE=false` (server sẽ in cảnh báo). Chạy sau proxy thì giữ `TRUST_PROXY=true`,
nếu không server thấy mọi request đến từ IP của proxy và giới hạn đăng nhập sẽ áp cho cả hệ thống.
 
**Sao lưu:** `docker compose exec db pg_dump -U meow meow > backup.sql`
 
## API
 
| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/health` | — | Kiểm tra server + DB |
| GET | `/api/invites/:code` | — | Mã mời còn dùng được không (giới hạn 10 lần/phút) |
| POST | `/api/auth/register` | — | `{code, username, displayName, password}` (giới hạn 10 lần/phút) |
| POST | `/api/auth/login` | — | `{username, password}` (giới hạn 10 lần/phút) |
| POST | `/api/auth/logout` | — | Xóa session |
| GET | `/api/auth/me` | đăng nhập | Người dùng hiện tại |
| GET | `/api/catalog` | đăng nhập | Cấp độ → bài → `wordIds` (nhẹ, có ETag) |
| GET | `/api/units/:id` | đăng nhập | Bài học đầy đủ + phần giáo trình |
| GET | `/api/levels/:n` | đăng nhập | Mọi bài của một cấp (cho bài kiểm tra cấp độ) |
| GET | `/api/progress` | đăng nhập | `{xp, stars, learned, practiced}` |
| POST | `/api/progress/learned` | đăng nhập | `{wordIds}` đã xem |
| POST | `/api/progress/attempts` | đăng nhập | Kết thúc bài: `{mode, unitId/level, kind?, correct, total}` → server tính XP, sao. `mode`: `practice`, `unit-test`, `level-test`, `final-test` |
| GET | `/api/my/items` | đăng nhập | Từ / ngữ pháp riêng của mình |
| POST | `/api/my/items` | đăng nhập | Thêm một mục `{kind, level, unitId \| null, data}` (`unitId: null` = bài "⭐ Từ của tôi") |
| POST | `/api/my/items/bulk` | đăng nhập | Nhập hàng loạt `{level, unitId, words[]}` — tất cả hoặc không gì cả, tối đa 200 dòng |
| PUT / DELETE | `/api/my/items/:id` | đăng nhập | Sửa / xóa (chỉ mục của chính mình, của người khác trả 404) |
| GET / POST | `/api/admin/invites` | admin | Danh sách / tạo mã mời `{role, note?, expiresInDays?}` |
| DELETE | `/api/admin/invites/:code` | admin | Xóa mã chưa dùng |
| GET | `/api/admin/users` | admin | Thành viên + tóm tắt tiến độ |
 
Lỗi luôn có dạng `{ error: "<mã>", message: "...", issues?: [{ path, message }] }`.
 
## Bảo mật
 
| Rủi ro | Cách xử lý |
|---|---|
| **SQL injection** | Drizzle luôn dùng truy vấn tham số hóa (`$1, $2…`); chỗ dùng `sql.raw` chỉ chứa hằng trong code. Thêm lớp validate đầu vào bằng zod |
| **XSS** | React tự escape mọi nội dung; không dùng `dangerouslySetInnerHTML`; có CSP chặn script lạ |
| **Lộ mật khẩu khi lộ DB** | scrypt có salt; session chỉ lưu SHA-256 của token |
| **Đánh cắp cookie** | `HttpOnly`; `Secure` khi chạy production |
| **Dò mật khẩu** | Giới hạn 10 lần thử/phút |
| **CSRF** | Cookie `SameSite=Lax` + API chỉ nhận JSON |
| **Xem/sửa dữ liệu người khác** | Mọi truy vấn tiến độ và từ riêng đều lọc theo user đang đăng nhập |
 
**Đánh đổi có chủ đích:** trang đăng nhập báo riêng *"không có tài khoản"* và *"sai mật khẩu"* để người dùng
đỡ bối rối. Đổi lại, người ngoài có thể dò được tên đăng nhập nào tồn tại. Chấp nhận được vì web nội bộ, chỉ đăng ký
bằng mã mời, và vẫn có giới hạn 10 lần thử/phút. Web công khai thì nên gộp thành một thông báo.
 
## Hiệu năng
 
Đo trên máy 2 nhân CPU:
 
| Kịch bản | Kết quả |
|---|---|
| Kiểm tra một mật khẩu (scrypt) | ~33 ms |
| 1000 lượt đăng nhập cùng lúc từ 1000 IP | Không lỗi; trung vị 7,8 s, chậm nhất 14,8 s |
| API khác trong lúc đó | Vẫn trả lời ~0,4 s (scrypt chạy bất đồng bộ, không chặn luồng chính) |
| 1000 request cùng lúc từ 1 IP | 10 thành công, 990 bị chặn ngay (429) |
 
Điểm nghẽn là scrypt (cố ý tốn CPU để chống dò mật khẩu) → scale theo số nhân CPU hoặc chạy nhiều instance.
Session lưu trong Postgres nên server không giữ trạng thái; khi chạy nhiều instance cần chuyển bộ đếm giới hạn sang Redis.
 
## Kiểm thử
 
- **`core`**: test đơn vị + **test bất biến trên toàn bộ dữ liệu thật**. Với mọi bài × mọi dạng luyện tập × 5 seed:
  câu trắc nghiệm có đúng 1 đáp án đúng, không có đáp án trùng, câu ghép đủ mảnh, nối từ không có 2 ô giống nhau…
- **`api`**: test tích hợp với **Postgres thật** qua `app.inject()`: luồng mã mời, chống dùng lại mã, session hết hiệu
  lực sau đăng xuất, tiến độ tách biệt giữa các tài khoản, từ chối điểm gian lận (`correct > total`), phân quyền admin,
  người này không xem/sửa/xóa được từ riêng của người khác, nhập hàng loạt tất cả hoặc không gì cả.
- **CI** (GitHub Actions): typecheck → test core → test API (Postgres service) → build.
 
Lỗi thật mà test và chạy thử đã tìm ra:
 
| Lỗi | Ở đâu |
|---|---|
| Dạng "dịch câu"/"nghe câu" có thể ra 2 đáp án giống hệt nhau | Bản HTML gốc |
| Nhấn Enter ở ô gõ chữ bị "rơi" sang nút Tiếp tục → nhảy câu, không thấy đúng/sai | Bản port |
| Trang admin đếm sai số lượt làm bài: subquery Drizzle in `"id"` không kèm tên bảng → Postgres hiểu nhầm cột | API |
| Đăng nhập xong bị đá về trang login: `queryClient.clear()` xóa luôn query `me` đang được theo dõi | Web |
| Nối từ có 2 ô giống nhau khi người dùng thêm trùng từ | Thêm từ của bạn |
 
## Lộ trình
 
- [x] **Bước 1**: Tách dữ liệu ra JSON + schema + báo cáo chất lượng
- [x] **Bước 2**: Monorepo, `core` có test, web React với 16 dạng luyện tập
- [x] **Bước 3**: Backend Fastify + PostgreSQL, mã mời, tiến độ theo tài khoản, trang admin, Docker, CI
- [x] Trang chủ như bản gốc, bài test tổng HSK 3.0, thông báo lỗi song ngữ
- [x] **Thêm từ của bạn**: từ vựng, ngữ pháp, nhập hàng loạt, sửa/xóa, gợi ý pinyin
- [ ] Admin đặt lại mật khẩu cho thành viên, người dùng tự đổi mật khẩu
- [ ] **Bước 4**: Ôn tập ngắt quãng (SRS) dựa trên bảng `attempts`, sổ lỗi sai
- [ ] **Bước 5**: AI qua backend (chat nhập vai, chấm câu tự đặt, "AI điền giúp" khi thêm từ), giới hạn lượt/ngày
- [ ] **Bước 6**: Luyện viết (Hanzi Writer), luyện nói, audio chuẩn
- [ ] Chưa port từ bản gốc: đề mô phỏng HSK 1 nhiều phần, "Quà của mèo", bảng pinyin, luyện nói/viết/tự đặt câu, ảnh cho từ tự thêm
 
## Ghi công
 
Ý tưởng, nội dung bài học và thiết kế giao diện gốc: chị mình. Phần HSK 1 tham khảo giáo trình *新HSK教程 1*
(chỉ dùng nội bộ, không phát hành công khai).
 