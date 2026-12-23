# Sức khỏe

App theo dõi sức khỏe cá nhân, chỉ một người dùng, chạy như PWA trên iPhone.

Hiện có:

- Đăng nhập một người dùng bằng mật khẩu, phiên lưu trong cookie `HttpOnly`.
- Số liệu buổi sáng: chọn ảnh chụp màn hình Huawei Health, app tự điền giấc ngủ, nhịp tim, HRV, SpO₂, điểm sẵn sàng; xem lại rồi mới lưu. Vẫn nhập tay được.
- Trang "Hôm nay": buổi tập trong ngày, gợi ý mức tập theo số liệu sáng nay, số liệu 6 ngày trước.
- Lịch tuần linh hoạt: báo nghỉ, trận đá banh, ngày làm coach; app tự xếp lại các buổi còn lại.
- Giáo án từng buổi (khởi động, bài chính, bài thay thế, bổ trợ, thả lỏng) và thư viện bài tập có hình.
- Manifest và icon để cài lên màn hình chính iPhone.

Chưa có: nhật ký tập luyện (số tạ, số lần), ăn uống tính calo, điểm phục hồi riêng của app, AI phân tích.

## Stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS 4
- Postgres (Neon) qua `pg` + Drizzle ORM
- Tesseract.js đọc chữ trên ảnh, chạy ngay trong trình duyệt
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

Mở <http://localhost:3000/setup> và đặt mật khẩu. Trang này chỉ dùng được một lần, xem mục Thiết lập lần đầu.

## Biến môi trường

| Biến | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | Có | Connection string Postgres. |
| `SESSION_SECRET` | Không | Khóa ký phiên, ít nhất 32 ký tự. Bỏ trống thì app tự sinh một khóa và lưu trong database. |
| `SETUP_TOKEN` | Không | Mã phải nhập ở `/setup`, ít nhất 16 ký tự. Bỏ trống thì `/setup` mở theo thời hạn sau deploy. |
| `APP_TIMEZONE` | Không | Múi giờ xác định "hôm nay". Mặc định `Asia/Ho_Chi_Minh`. |

## Thiết lập lần đầu

Chỉ cần `DATABASE_URL`. Trang `/setup` đặt mật khẩu cho chủ app và chỉ dùng được khi chưa có mật khẩu.

- Không đặt `SETUP_TOKEN`: mỗi lần chạy `npm run db:migrate` (tức mỗi lần deploy) khi app chưa có mật khẩu, `/setup` mở trong 60 phút rồi tự đóng. Trong khoảng đó ai mở trang trước thì người đó đặt mật khẩu, nên hãy đặt ngay sau khi deploy. Hết hạn thì deploy lại để mở tiếp.
- Có đặt `SETUP_TOKEN`: `/setup` không có thời hạn nhưng đòi đúng mã này. Dùng khi không thể đặt mật khẩu ngay sau khi deploy.

Sau khi có mật khẩu, `/setup` đóng hẳn trong cả hai trường hợp.

## Đọc ảnh Huawei Health

- Ảnh được đọc trên thiết bị bằng Tesseract.js trong web worker. Ảnh không được gửi lên server và không cần API key.
- `scripts/copy-ocr-assets.mjs` chép engine và model tiếng Việt từ `node_modules` vào `public/ocr` trước mỗi lần `dev` và `build`. Thư mục này không commit.
- `src/lib/watch/parse.ts` tìm số theo vị trí so với nhãn tiếng Việt của Huawei Health (Chế độ Ngủ, Nhịp tim, thẻ Trạng thái sẵn sàng). Số nào đọc chưa chắc thì form viền cam để so lại với ảnh.
- Test chỉ dùng số bịa. Repo này public: không commit ảnh chụp màn hình thật.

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
    (app)/          Các trang sau đăng nhập: Hôm nay, Lịch tuần, Giáo án, Bài tập, Nhập liệu, Cài đặt
    login/, setup/  Đăng nhập và thiết lập mật khẩu lần đầu
    api/health/     Health check (không chạm database)
    manifest.ts     Web app manifest (PWA)
  components/       UI dùng chung
  db/               Drizzle schema và kết nối
  lib/              Phiên đăng nhập, mật khẩu, rate limit, validate form, truy vấn
    plan/           Xếp lịch tuần
    training/       Bài tập, giáo án, gợi ý mức tập theo điểm sẵn sàng
    watch/          Đọc ảnh Huawei Health
  proxy.ts          Chuyển hướng người chưa đăng nhập về /login
drizzle/            Migration SQL
public/exercises/   Hình bài tập (CC BY-SA 4.0)
scripts/migrate.mjs Chạy migration và mở thời hạn /setup khi chưa có mật khẩu
```

## Bảo mật

- Mật khẩu băm bằng scrypt (`node:crypto`), không lưu dạng thô.
- Phiên là JWT ký HS256 trong cookie `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 90 ngày. Khóa ký lấy từ `SESSION_SECRET`, hoặc do app tự sinh và lưu trong bảng `app_state` (ai đọc được database thì vốn đã đọc được toàn bộ dữ liệu).
- `proxy.ts` chỉ là lớp chuyển hướng. Kiểm tra quyền thật nằm ở `requireOwner()` trong `src/lib/dal.ts`, gọi ở mọi trang và Server Action đọc hay ghi dữ liệu.
- Đăng nhập và thiết lập bị giới hạn 5 lần mỗi 15 phút theo địa chỉ, và 30 lần mỗi 15 phút tính chung. Bộ đếm nằm trong bảng `rate_limits`, nên mọi instance serverless dùng chung.

## Deploy (Vercel + Neon)

Cấu hình nằm trong `vercel.json`:

- Build command: `npm run db:migrate && npm run build`, nên migration chạy trước mỗi lần build production.
- Function chạy ở `sin1` (Singapore), cùng khu vực với database Neon.
- Chỉ nhánh production (`main`) được build. Các nhánh khác bị bỏ qua để bản preview không chạy migration vào database thật. Việc này do `scripts/vercel-ignore.mjs` quyết định theo `VERCEL_ENV`.

Trong Vercel chỉ cần đặt `DATABASE_URL` cho môi trường Production. Mỗi lần push lên `main` Vercel tự deploy.

## Lưu ý khi sửa code

- Next.js 16 bật Cache Components: mọi thành phần đọc cookie, `searchParams` hay database phải nằm trong `<Suspense>`. Xem `AGENTS.md` và tài liệu trong `node_modules/next/dist/docs/`.
- Next giữ các trang đã ghé ở trạng thái ẩn (Activity). Form dùng input uncontrolled cần `key` đổi theo dữ liệu, xem `src/app/(app)/checkin/page.tsx`.

## Ghi công

Hình bài tập trong `public/exercises` phỏng theo [Everkinetic](https://github.com/everkinetic/data) của Greg Priday và Frank Paczynski, giấy phép [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Các thay đổi ghi trong `public/exercises/LICENSE.md`.
