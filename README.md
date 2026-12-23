# Sức khỏe

App theo dõi sức khỏe cá nhân, chỉ một người dùng, chạy như PWA trên iPhone.

Hiện có (bước 1):

- Đăng nhập một người dùng bằng mật khẩu, phiên lưu trong cookie `HttpOnly`.
- Form nhập số liệu buổi sáng: giấc ngủ, điểm giấc ngủ, nhịp tim nghỉ, HRV, năng lượng, độ mỏi cơ.
- Trang "Hôm nay" hiển thị số liệu hôm nay và 6 ngày trước.
- Manifest và icon để cài lên màn hình chính iPhone.

Chưa có: nhật ký tập luyện, ăn uống tính calo, điểm phục hồi, AI đọc ảnh chụp màn hình và phân tích.

## Stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS 4
- Postgres (Neon) qua `pg` + Drizzle ORM
- Vitest cho unit test

## Chạy trên máy (PowerShell)

Cần Node.js 22 và một Postgres (local hoặc connection string của Neon).

```powershell
npm install
Copy-Item .env.example .env.local   # rồi điền giá trị
npm run db:migrate                  # cần biến DATABASE_URL trong shell, xem bên dưới
npm run dev
```

`npm run db:migrate` đọc `DATABASE_URL` từ biến môi trường của shell, không tự đọc `.env.local`:

```powershell
$env:DATABASE_URL = "postgresql://..."
npm run db:migrate
```

Mở <http://localhost:3000/setup>, nhập `SETUP_TOKEN` và đặt mật khẩu. Trang này chỉ dùng được một lần.

## Biến môi trường

| Biến | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | Có | Connection string Postgres. |
| `SESSION_SECRET` | Có | Khóa ký phiên, ít nhất 32 ký tự. `openssl rand -base64 48` |
| `SETUP_TOKEN` | Lần đầu | Mã dùng một lần cho `/setup`, ít nhất 16 ký tự. Có thể xóa sau khi đặt mật khẩu. |
| `APP_TIMEZONE` | Không | Múi giờ xác định "hôm nay". Mặc định `Asia/Ho_Chi_Minh`. |

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy dev server. |
| `npm run build` / `npm start` | Build và chạy production. |
| `npm run typecheck` | Kiểm tra kiểu. |
| `npm run lint` | ESLint. |
| `npm test` | Unit test (Vitest). |
| `npm run db:generate` | Sinh migration SQL từ `src/db/schema.ts`. |
| `npm run db:migrate` | Áp migration trong `drizzle/` vào database. |

## Cấu trúc

```
src/
  app/
    (app)/          Các trang sau đăng nhập: Hôm nay, Nhập liệu, Cài đặt
    login/, setup/  Đăng nhập và thiết lập mật khẩu lần đầu
    api/health/     Health check (không chạm database)
    manifest.ts     Web app manifest (PWA)
  components/       UI dùng chung
  db/               Drizzle schema và kết nối
  lib/              Phiên đăng nhập, mật khẩu, rate limit, validate form, truy vấn
  proxy.ts          Chuyển hướng người chưa đăng nhập về /login
drizzle/            Migration SQL
scripts/migrate.mjs Chạy migration
```

## Bảo mật

- Mật khẩu băm bằng scrypt (`node:crypto`), không lưu dạng thô.
- Phiên là JWT ký HS256 trong cookie `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 90 ngày.
- `proxy.ts` chỉ là lớp chuyển hướng. Kiểm tra quyền thật nằm ở `requireOwner()` trong `src/lib/dal.ts`, gọi ở mọi trang và Server Action đọc hay ghi dữ liệu.
- Đăng nhập và thiết lập bị giới hạn 5 lần mỗi 15 phút theo địa chỉ, và 30 lần mỗi 15 phút tính chung. Bộ đếm nằm trong bảng `rate_limits`, nên mọi instance serverless dùng chung.

## Deploy (Vercel + Neon)

Cấu hình nằm trong `vercel.json`:

- Build command: `npm run db:migrate && npm run build`, nên migration chạy trước mỗi lần build production.
- Function chạy ở `sin1` (Singapore), cùng khu vực với database Neon.
- Chỉ nhánh production (`main`) được build. Các nhánh khác bị bỏ qua để bản preview không chạy migration vào database thật.

Đặt các biến môi trường ở bảng trên trong Vercel, môi trường Production. Mỗi lần push lên `main` Vercel tự deploy.

## Lưu ý khi sửa code

- Next.js 16 bật Cache Components: mọi thành phần đọc cookie, `searchParams` hay database phải nằm trong `<Suspense>`. Xem `AGENTS.md` và tài liệu trong `node_modules/next/dist/docs/`.
- Next giữ các trang đã ghé ở trạng thái ẩn (Activity). Form dùng input uncontrolled cần `key` đổi theo dữ liệu, xem `src/app/(app)/checkin/page.tsx`.
