# 🐱 Meow Meow — Học tiếng Trung theo HSK 3.0

Web học tiếng Trung cho người Việt: từ vựng (có phân tích bộ thủ), ngữ pháp, hội thoại, 16 dạng luyện tập,
kiểm tra có chấm sao. Mỗi người một tài khoản (đăng ký bằng mã mời), tiến độ lưu trên server nên học trên
điện thoại hay máy tính đều liền mạch.

Phát triển từ bản HTML một file do chị mình viết, chuyển sang monorepo TypeScript: React + Fastify + PostgreSQL.

## Kiến trúc

```
packages/
  content/  @meow/content  Dữ liệu bài học (JSON) + schema zod. Script tách dữ liệu từ bản HTML gốc
  core/     @meow/core     Logic thuần TS: tạo câu hỏi, ghép đề, chấm điểm, luật XP/sao — dùng chung web & API
apps/
  api/      @meow/api      Fastify + Drizzle ORM + PostgreSQL: đăng nhập, nội dung, tiến độ, quản trị
  web/      @meow/web      React 19 + Vite + React Router + TanStack Query
```

```
                     ┌──────────── @meow/core (câu hỏi, chấm điểm, XP/sao) ────────────┐
                     ▼                                                                    ▼
Trình duyệt ── React (apps/web) ──/api──► Fastify (apps/api) ──► PostgreSQL ◄── seed ── @meow/content (JSON)
```

Production chạy **một container**: Fastify vừa phục vụ API vừa phục vụ giao diện đã build, cạnh một container Postgres.

### Một số quyết định thiết kế

| Quyết định | Lý do |
|---|---|
| Logic quiz nằm trong `core`, không phụ thuộc UI | Test được; server dùng **cùng hàm** để tính XP/sao, nên client không tự cộng điểm được |
| Tiến độ ghi theo **hành động** (đã xem từ, làm xong bài), không ghi đè cả cục | Học trên 2 thiết bị cùng lúc không xóa mất tiến độ của nhau |
| Session bằng cookie `httpOnly`, DB chỉ lưu **SHA-256 của token** | JavaScript không đọc được token; lộ DB cũng không dùng được session |
| Mật khẩu: `scrypt` có sẵn trong Node | Không cần thư viện native; lưu tham số trong hash để sau này tăng độ khó |
| Đăng ký bằng **mã mời** dùng một lần (khóa `FOR UPDATE`) | Web nội bộ; hai người dùng cùng một mã cùng lúc thì chỉ một người thành công |
| Drizzle ORM (không dùng Prisma) | Thuần TypeScript, không có binary engine; migration ra file SQL đọc được |
| Nội dung tự nạp khi khởi động nếu **hash thay đổi** | Deploy nội dung mới là tự cập nhật; không xóa từ cũ mà tiến độ đang tham chiếu |
| Nội dung API yêu cầu đăng nhập, có **ETag** | Dữ liệu giáo trình là private; tải lại chỉ tốn một lần trả 304 |
| Node ≥ 22.18 chạy `.ts` trực tiếp | API không cần bước build; image nhỏ, ít cấu hình |

## Chạy khi phát triển

Cần Node ≥ 22.18 và PostgreSQL (cài sẵn, hoặc `docker compose up -d db`).

```bash
npm install
cp apps/api/.env.example apps/api/.env      # sửa DATABASE_URL nếu cần
npm run dev:api     # http://localhost:3000 — lần đầu in ra "Mã mời ADMIN đầu tiên: XXXXXXXXXX"
npm run dev:web     # http://localhost:5173 (tab khác) — mở /register?code=XXXXXXXXXX để tạo admin
```

| Lệnh | |
|---|---|
| `npm run check` | typecheck + test + build (giống CI) |
| `npm run test:core` / `test:api` | test riêng từng phần (`test:api` cần Postgres, mặc định `postgres://postgres@localhost:5432/meow_test`, đổi bằng `TEST_DATABASE_URL`) |
| `npm run content` | tạo lại dữ liệu từ file HTML gốc (`packages/content/input/meow.html`) |
| `npm run invite -w @meow/api -- --note "Mẹ" --days 7` | tạo mã mời từ dòng lệnh (`--admin` cho quyền admin) |
| `npm run db:generate -w @meow/api` | sinh migration SQL sau khi sửa `apps/api/src/db/schema.ts` |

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
`http://IP:3000` thì đặt `COOKIE_SECURE=false` (server sẽ in cảnh báo).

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
| POST | `/api/progress/attempts` | đăng nhập | Kết thúc bài: `{mode, unitId/level, kind?, correct, total}` → server tính XP, sao |
| GET/POST | `/api/admin/invites` | admin | Danh sách / tạo mã mời `{role, note?, expiresInDays?}` |
| DELETE | `/api/admin/invites/:code` | admin | Xóa mã chưa dùng |
| GET | `/api/admin/users` | admin | Thành viên + tóm tắt tiến độ |

## Kiểm thử

- **`core`** (33 test): ngoài test đơn vị còn có **test bất biến trên toàn bộ dữ liệu thật**. Với mọi bài × mọi dạng luyện tập × 5 seed: câu trắc nghiệm có đúng 1 đáp án đúng, không có đáp án trùng, câu ghép đủ mảnh… Test này tìm ra một lỗi có sẵn ở bản gốc (2 đáp án giống hệt nhau ở dạng dịch câu).
- **`api`** (24 test): test tích hợp với **Postgres thật** qua `app.inject()`. Bao gồm luồng mã mời, chống dùng lại mã, lỗi đăng nhập không lộ tên người dùng, session hết hiệu lực sau đăng xuất, tiến độ tách biệt giữa các tài khoản, server từ chối điểm gian lận (`correct > total`), phân quyền admin. Test này bắt được một lỗi SQL thật (subquery đếm nhầm cột `id`).
- **CI** (GitHub Actions): typecheck → test core → test API (Postgres service) → build.

## Lộ trình

- [x] **Bước 1**: Tách dữ liệu ra JSON + schema + báo cáo chất lượng
- [x] **Bước 2**: Monorepo, `core` có test, web React với 16 dạng luyện tập
- [x] **Bước 3**: Backend Fastify + PostgreSQL, mã mời, tiến độ theo tài khoản, trang admin, Docker, CI
- [ ] **Bước 4**: Ôn tập ngắt quãng (SRS) dựa trên bảng `attempts`, sổ lỗi sai
- [ ] **Bước 5**: AI qua backend (chat nhập vai, chấm câu tự đặt, tự điền khi thêm từ), giới hạn lượt/ngày
- [ ] **Bước 6**: Luyện viết (Hanzi Writer), luyện nói, audio chuẩn
- [ ] Chưa port từ bản gốc: thêm từ riêng, đề mô phỏng HSK 1 nhiều phần, "Quà của mèo", bảng pinyin, luyện nói/viết/tự đặt câu

## Ghi công

Ý tưởng, nội dung bài học và thiết kế giao diện gốc: chị mình. Phần HSK 1 tham khảo giáo trình *新HSK教程 1*
(chỉ dùng nội bộ, không phát hành công khai).
# HSK
