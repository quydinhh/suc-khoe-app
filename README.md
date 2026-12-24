# Sức khỏe

App theo dõi sức khỏe cá nhân, chỉ một người dùng, chạy như PWA trên iPhone.

Hiện có:

- Đăng nhập một người dùng bằng mật khẩu, phiên lưu trong cookie `HttpOnly`.
- Số liệu buổi sáng: chọn ảnh chụp màn hình Huawei Health, app tự điền giấc ngủ, nhịp tim, HRV, SpO₂, điểm sẵn sàng; xem lại rồi mới lưu. Vẫn nhập tay được.
- Trang "Hôm nay": cập nhật nhanh trong vài chạm, lời nhắc của huấn luyện viên, buổi tập trong ngày với mức tạ đề xuất.
- Nhật ký tạ: xong hiệp nào chạm là lưu hiệp đó, đếm giờ nghỉ giữa hiệp, đề xuất số kí và số lần cho buổi sau.
- Trận đấu và buổi chạy: chọn ảnh chia sẻ dài của Huawei Health, app đọc số, nhận xét và chỉnh buổi chạy sau theo nhịp tim.
- Trang "Tiến bộ": tổng kết tuần, mức tạ từng bài, các trận và buổi chạy.
- Thông báo đẩy: nhắc nhập số liệu sáng, giờ tập, và buổi tối khi hôm đó còn thiếu.
- Lịch tuần linh hoạt: báo nghỉ, trận đá banh, ngày làm coach; app tự xếp lại các buổi còn lại.
- Giáo án từng buổi (khởi động, bài chính, bài thay thế, bổ trợ, thả lỏng) và thư viện bài tập có hình chuyển động.
- Tab "Coach": toàn bộ app coach Siết dáng dành cho PT, mở được khi mất mạng.
- Manifest và icon để cài lên màn hình chính iPhone.

Chưa có: ăn uống tính calo, điểm phục hồi riêng của app, AI phân tích.

## Stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS 4
- Postgres (Neon) qua `pg` + Drizzle ORM
- `web-push` gửi thông báo theo chuẩn Web Push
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
| `CRON_SECRET` | Không | Có đặt thì `/api/reminders` chỉ nhận lời gọi kèm `Authorization: Bearer <giá trị>`. Vercel tự gửi header này. |
| `APP_TIMEZONE` | Không | Múi giờ xác định "hôm nay". Mặc định `Asia/Ho_Chi_Minh`. |

## Thiết lập lần đầu

Chỉ cần `DATABASE_URL`. Trang `/setup` đặt mật khẩu cho chủ app và chỉ dùng được khi chưa có mật khẩu.

- Không đặt `SETUP_TOKEN`: mỗi lần chạy `npm run db:migrate` (tức mỗi lần deploy) khi app chưa có mật khẩu, `/setup` mở trong 60 phút rồi tự đóng. Trong khoảng đó ai mở trang trước thì người đó đặt mật khẩu, nên hãy đặt ngay sau khi deploy. Hết hạn thì deploy lại để mở tiếp.
- Có đặt `SETUP_TOKEN`: `/setup` không có thời hạn nhưng đòi đúng mã này. Dùng khi không thể đặt mật khẩu ngay sau khi deploy.

Sau khi có mật khẩu, `/setup` đóng hẳn trong cả hai trường hợp.

## Đọc ảnh Huawei Health

- Ảnh được đọc trên thiết bị bằng Tesseract.js trong web worker. Ảnh không được gửi lên server và không cần API key.
- `scripts/copy-ocr-assets.mjs` chép engine và model tiếng Việt từ `node_modules` vào `public/ocr` trước mỗi lần `dev` và `build`. Thư mục này không commit.
- `src/lib/watch/activity.ts` đọc ảnh chia sẻ dài của trận đấu và buổi chạy. Ngày giờ trên ảnh này in rất nhạt nên phần đầu ảnh được đọc thêm một lần với độ tương phản cao hơn.
- `src/lib/watch/parse.ts` tìm số theo vị trí so với nhãn tiếng Việt của Huawei Health (Chế độ Ngủ, Nhịp tim, thẻ Trạng thái sẵn sàng). Số nào đọc chưa chắc thì form viền cam để so lại với ảnh.
- Test chỉ dùng số bịa. Repo này public: không commit ảnh chụp màn hình thật.

## Đề xuất mức tập

Toàn bộ là hàm thuần trong `src/lib/training`, có unit test:

- `progression.ts`: làm đủ số lần ở mọi hiệp rồi mới tăng tạ, mỗi lần không quá 10% (theo ACSM). Hụt hai buổi liền hoặc nghỉ hơn 3 tuần thì giảm khoảng 10%. Điểm sẵn sàng thấp thì bớt hiệp và bớt tạ.
- `cycle.ts`: chu kỳ 5 tuần (4 tuần tăng dần, tuần 5 nhẹ), xoay ba giai đoạn Nền tảng, Sức mạnh, Khối lượng. Tính từ thứ Hai của tuần tập đầu tiên, nghỉ quá 3 tuần thì tính lại; không lưu trong database. `guides.ts` đổi số hiệp, số lần và bài phụ theo chu kỳ, `conditioning.ts` đổi số vòng chạy và độ dốc.
- `conditioning.ts`: lấy nhịp tim cao nhất từng ghi ở các buổi nặng để tính vùng cho Zone 2, chạy mô phỏng trận và 4 × 4 phút.
- `coach.ts`: lời nhắc trong ngày và nhận xét tuần.

## Thông báo

- `vercel.json` khai báo một Vercel Schedule gọi `/api/reminders` mỗi giờ từ 5 đến 22 giờ, giờ Việt Nam. Trên gói Hobby, Vercel có thể gọi trễ tối đa 15 phút.
- `src/lib/push/reminders.ts` quyết định nhắc gì: việc đã làm rồi thì không nhắc, mỗi loại tối đa một lần mỗi ngày.
- Cặp khóa VAPID do app tự sinh ở lần dùng đầu và lưu trong bảng `app_state`.
- iPhone chỉ nhận thông báo khi app được mở từ Màn hình chính (iOS 16.4 trở lên) và người dùng tự bấm "Bật thông báo".

## Claude phân tích

App không gọi AI. Claude chạy bên ngoài theo lịch, bằng gói của chủ app, và dùng `/api/coach`:

- `GET /api/coach` trả số liệu các tuần gần nhất, lịch tập và đề xuất của app cho hôm nay.
- `PUT /api/coach` nhận `{ "headline": "…", "points": [{ "tone": "good" | "watch" | "act", "text": "…" }] }`, tối đa 3 ý. Bản phân tích hiện ở trang Hôm nay, bản đầu tiên trong ngày được gửi kèm thông báo.

Cả hai cần header `Authorization: Bearer <mã>`. Tạo, đổi hoặc hủy mã trong Cài đặt, mục "Claude phân tích".

## Tab Coach

Tab Coach là app [Siết dáng](https://github.com/quydinhh/siet-dang) chạy ngay trong app này. Học viên vẫn dùng app Siết dáng riêng, không vào được app này.

- Nguồn duy nhất là `index.html` của repo `siet-dang`. Sửa ở đó, rồi chạy `npm run sync:coach -- <đường dẫn tới index.html>` để sinh lại `public/coach`. Không sửa tay trong `public/coach`.
- Phần chỉ dành cho tab Coach trong nguồn đi theo cờ `EMBED` (thẻ `html` có `data-embed`).
- Dữ liệu coach nằm ở máy chủ và database riêng của Siết dáng. PT nhập mã một lần, mã lưu trên máy đó; không ghi mã hay dữ liệu học viên vào repo này.
- `next.config.ts` đặt Content-Security-Policy riêng cho `/coach`: chỉ chạy script của chính trang và chỉ gọi máy chủ coach.
- `public/coach-sw.js` giữ bản offline và nhận thông báo cho PT, tách khỏi `public/sw.js`.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy dev server. |
| `npm run build` / `npm start` | Build và chạy production. |
| `npm run typecheck` | Kiểm tra kiểu. |
| `npm run lint` | ESLint. |
| `npm test` | Unit test (Vitest). |
| `npm run sync:coach` | Sinh lại `public/coach` từ repo `siet-dang`. |
| `npm run db:generate` | Sinh migration SQL từ `src/db/schema.ts`. |
| `npm run db:migrate` | Áp migration trong `drizzle/` vào database. |

## Cấu trúc

```
src/
  app/
    (app)/          Các trang sau đăng nhập: Hôm nay, Lịch tuần, Giáo án, Bài tập, Nhập số liệu, Tiến bộ, Cài đặt
    login/, setup/  Đăng nhập và thiết lập mật khẩu lần đầu
    api/health/     Health check (không chạm database)
    api/reminders/  Gửi các thông báo tới giờ
    api/coach/      Số liệu cho Claude đọc và nơi nhận bản phân tích
    manifest.ts     Web app manifest (PWA)
  components/       UI dùng chung
  db/               Drizzle schema và kết nối
  lib/              Phiên đăng nhập, mật khẩu, rate limit, validate form, truy vấn
    plan/           Xếp lịch tuần
    push/           Thông báo đẩy
    training/       Bài tập, giáo án, đề xuất mức tập, nhận xét
    watch/          Đọc ảnh Huawei Health
  proxy.ts          Chuyển hướng người chưa đăng nhập về /login
drizzle/            Migration SQL
public/sw.js        Service worker: hiện thông báo, mất mạng thì đưa về tab Coach
public/coach/       Tab Coach, sinh bởi scripts/sync-coach.mjs
public/coach-sw.js  Service worker của tab Coach: bản offline và thông báo cho PT
public/exercises/   Hình bài tập: `<id>.webp` chuyển động, `-still` một khung, `-thumb` ảnh vuông nhỏ
scripts/migrate.mjs Chạy migration và mở thời hạn /setup khi chưa có mật khẩu
```

## Bảo mật

- Mật khẩu băm bằng scrypt (`node:crypto`), không lưu dạng thô.
- Phiên là JWT ký HS256 trong cookie `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 90 ngày. Khóa ký lấy từ `SESSION_SECRET`, hoặc do app tự sinh và lưu trong bảng `app_state` (ai đọc được database thì vốn đã đọc được toàn bộ dữ liệu).
- `proxy.ts` chỉ là lớp chuyển hướng. Kiểm tra quyền thật nằm ở `requireOwner()` trong `src/lib/dal.ts`, gọi ở mọi trang và Server Action đọc hay ghi dữ liệu.
- Đăng nhập và thiết lập bị giới hạn 5 lần mỗi 15 phút theo địa chỉ, và 30 lần mỗi 15 phút tính chung. Bộ đếm nằm trong bảng `rate_limits`, nên mọi instance serverless dùng chung.

- `/api/coach` chỉ nhận mã kết nối tạo trong Cài đặt. Database chỉ giữ SHA-256 của mã, nên mã hiện đúng một lần.
- `/api/reminders` không cần đăng nhập: nó không nhận dữ liệu, không trả thông tin gì và gửi mỗi lời nhắc một lần mỗi ngày. Địa chỉ thiết bị nhận thông báo chỉ được chấp nhận nếu thuộc dịch vụ push của Apple, Google, Mozilla hoặc Microsoft.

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

Hình bài tập trong `public/exercises` do dự án tự dựng bằng [Blender](https://www.blender.org) từ mẫu cơ thể người của [MakeHuman](https://static.makehumancommunity.org) (CC0).
