# Sức khỏe

App theo dõi sức khỏe cá nhân, chỉ một người dùng, chạy như PWA trên iPhone.

Hiện có:

- Đăng nhập một người dùng bằng mật khẩu, phiên lưu trong cookie `HttpOnly`.
- Số liệu buổi sáng: chọn ảnh chụp màn hình Huawei Health, app tự điền giấc ngủ, nhịp tim, HRV, SpO₂, điểm sẵn sàng; xem lại rồi mới lưu. Vẫn nhập tay được.
- Trang "Hôm nay": cập nhật nhanh trong vài chạm, lời nhắc của huấn luyện viên, buổi tập trong ngày với mức tạ đề xuất.
- Nhật ký tạ: xong hiệp nào chạm là lưu hiệp đó, đếm giờ nghỉ giữa hiệp, tự sang hiệp và bài kế tiếp, đề xuất số kí và số lần cho buổi sau.
- Trận đấu và buổi chạy: chọn ảnh chia sẻ dài của Huawei Health, app đọc số, nhận xét và chỉnh buổi chạy sau theo nhịp tim.
- Trang "Tiến bộ": tổng kết tuần, tổng kết từng chu kỳ 5 tuần, xu hướng 4 tuần và 3 tháng (gồm giờ đi ngủ), mức tạ từng bài, các trận và buổi chạy với tốc độ và quãng đường mỗi phút theo thời gian.
- Thông báo đẩy: nhắc nhập số liệu sáng, giờ tập, và buổi tối khi hôm đó còn thiếu.
- Lịch tuần linh hoạt: báo ốm, báo nghỉ một hay nhiều ngày, trận đá banh, ngày làm coach; app tự xếp lại các buổi còn lại, báo buổi nào đã dời và cho hoàn tác thay đổi vừa rồi.
- Bản phân tích mỗi ngày do Claude viết từ bên ngoài, xem mục "Claude phân tích".
- Hồ sơ trong Cài đặt (tên, năm sinh, giới tính, chiều cao, nhịp tim tối đa trên đồng hồ) và cân nặng, mục nào cũng có thể để trống.
- Tải toàn bộ dữ liệu về máy thành một file JSON, trong Cài đặt. Quá 7 ngày chưa tải thì app nhắc ở trang Tiến bộ và trong thông báo tối Chủ nhật.
- Giáo án từng buổi (khởi động, bài chính, bài thay thế, bổ trợ, thả lỏng) và thư viện bài tập có hình chuyển động.
- Tab "Coach": toàn bộ app coach Siết dáng dành cho PT, mở được khi mất mạng.
- Manifest và icon để cài lên màn hình chính iPhone.

Chưa có: ăn uống tính calo, điểm phục hồi riêng của app.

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

### Quên mật khẩu

1. Trong Neon, mở **SQL Editor** của database và chạy `delete from app_credentials;`. Lệnh này chỉ xóa mật khẩu, mọi số liệu còn nguyên.
2. Trong Vercel, mở **Deployments**, chọn bản mới nhất rồi bấm **Redeploy**.
3. Deploy xong thì mở `/setup` ngay và đặt mật khẩu mới. Trong 60 phút đó ai mở trang trước thì người đó đặt mật khẩu.

Máy nào đang đăng nhập thì vẫn vào được như cũ.

## Khôi phục từ file đã tải về

Tạo một project Neon mới, bấm **Connect** và chép chuỗi kết nối. Chỉ nạp vào database trống; database đã có dữ liệu thì script dừng và không ghi gì. Làm trước khi mở `/setup`, vì app tự tạo lịch tuần ngay lần mở đầu tiên.

```powershell
npm ci
$env:DATABASE_URL = Read-Host "Chuoi ket noi"   # dan vao day de chuoi khong nam trong lich su lenh
npm run db:restore -- suc-khoe-2026-12-24.json
Remove-Item Env:DATABASE_URL
```

Script in số dòng của từng bảng. Sau đó đổi `DATABASE_URL` trong Vercel sang database mới rồi deploy lại.

Không chạy `db:migrate` trước. Script tự tạo bảng đúng như lúc file được tải, nạp dữ liệu, rồi mới chạy các migration sau đó, để số cũ được đổi theo nếu cách ghi đã đổi (ví dụ số kí mỗi bên).

File không chứa mật khẩu và các khóa của app, nên sau đó cần đặt mật khẩu ở `/setup`, bật lại thông báo và tạo lại mã trong mục "Claude phân tích". Dữ liệu tab Coach nằm ở database khác, không có trong file này.

## Đọc ảnh Huawei Health

- Ảnh được đọc trên thiết bị bằng Tesseract.js trong web worker. Ảnh không được gửi lên server và không cần API key.
- `scripts/copy-ocr-assets.mjs` chép engine và model tiếng Việt từ `node_modules` vào `public/ocr` trước mỗi lần `dev` và `build`. Thư mục này không commit.
- `src/lib/watch/activity.ts` đọc ảnh chia sẻ dài của trận đấu và buổi chạy. Ngày giờ trên ảnh này in rất nhạt nên phần đầu ảnh được đọc thêm một lần với độ tương phản cao hơn, ảnh nền tối thì đảo màu. Huawei bỏ hẳn dòng căng thẳng ưa khí, kỵ khí khi buổi tập không tới mức đó, nên form ghi rõ số nào không thấy trong ảnh.
- `src/lib/watch/parse.ts` tìm số theo vị trí so với nhãn tiếng Việt của Huawei Health (Chế độ Ngủ, Nhịp tim, thẻ Trạng thái sẵn sàng). Số nào đọc chưa chắc thì form viền cam để so lại với ảnh.
- Test chỉ dùng số bịa. Repo này public: không commit ảnh chụp màn hình thật.

## Đề xuất mức tập

Toàn bộ là hàm thuần trong `src/lib/training`, có unit test:

- `readiness.ts`: mức tập trong ngày từ điểm sẵn sàng, giấc ngủ và các buổi vừa tập.
- `illness.ts`: ốm kéo dài tới khi chủ app nói khác, kể cả những ngày không mở app. Sau đó mỗi ngày ốm đổi một ngày tập nhẹ (ít nhất 2, nhiều nhất 14): ngày đầu chỉ tập nhẹ, ngày thứ hai có tạ nhẹ, từ ngày thứ ba mới đá banh lại. Ốm lại trong những ngày tập nhẹ thì tính là cùng một đợt. Số ngày là quy ước của app.
- `usual.ts`: mức thường của HRV và nhịp tim nghỉ, là trung vị 28 ngày trước đó, cần ít nhất 14 sáng. Khi không có điểm sẵn sàng mà HRV thấp và nhịp tim nghỉ cao hơn mức thường cùng lúc thì giữ mức tạ, không hạ thêm. Các mốc này tự chọn qua mô phỏng, không phải mốc y khoa.
- `progression.ts`: làm đủ số lần ở mọi hiệp rồi mới tăng tạ, mỗi lần không quá 10% (theo ACSM) và tính trên tổng tạ, kể cả đòn và cả hai bên. Tạ nhỏ mà nấc kế tiếp vượt 10% thì phải làm được nhiều lần hơn, tính theo công thức Epley. Mức giảm làm tròn về nấc tạ gần nhất, không dưới thanh đòn 20 kg. Hụt hai buổi liền hoặc bỏ một bài hơn 3 tuần thì giảm khoảng 10%. Nghỉ tạ hơn 2 tuần thì giữ mức cũ, hơn 4 tuần giảm khoảng 20%, hơn 8 tuần giảm khoảng 40%. Buổi tập lúc mệt hoặc trong tuần nhẹ không bị tính là hụt.
- `cycle.ts`: chu kỳ 5 tuần (4 tuần tăng dần, tuần 5 nhẹ), xoay ba giai đoạn Nền tảng, Sức mạnh, Khối lượng. Tuần bắt đầu lưu ở `app_state`, khóa `cycle_anchor`; chỉ tính lại khi nghỉ quá 3 tuần, nên nhập bù hay xóa buổi cũ không làm lệch chu kỳ. `guides.ts` đổi số hiệp, số lần và bài phụ theo chu kỳ, `conditioning.ts` đổi số vòng chạy và độ dốc.
- `cycle-review.ts`: tổng kết 4 tuần tăng dần của một chu kỳ, tính lại từ dữ liệu mỗi lần mở, không lưu. Bài tạ so buổi đầu với buổi tốt hơn trong hai buổi cuối, bỏ ngày mệt. Giấc ngủ và quãng đường trong trận chỉ báo thay đổi khi vượt 3 lần sai số chuẩn. Các mốc 75% số buổi, 3 buổi mỗi bài và 4 trận là quy ước của app.
- `conditioning.ts`: nhịp tim tối đa lấy theo thứ tự: mức cài trên đồng hồ (chỉ vượt lên khi hai buổi nặng cùng cao hơn), mức cao nhất của các buổi nặng, rồi mới tới ước tính theo tuổi. Mức theo tuổi chỉ dùng để đặt mục tiêu, không dùng để chấm một buổi nặng hay nhẹ. Zone 2 là 59–74% HRR, cùng vùng "Ưa khí cơ bản" của Huawei Health, với nhịp tim nghỉ là trung vị của 7 sáng gần nhất; chưa có nhịp tim nghỉ thì dùng 64–76% nhịp tối đa. Trận nhẹ không kéo mức tối đa xuống. Một đỉnh đứng riêng (lệch quá 8 nhịp) và cao xa so với nhịp trung bình của chính buổi đó thì chỉ được tính tới mức mà nhịp trung bình cho phép, vì đồng hồ có thể đo nhầm. Thiếu số của một vùng thì coi là chưa biết, không coi là 0. Tốc độ chạy cũng chỉ tăng từng bước. Mức nặng của buổi (`estimateEffort`) app tự chấm Nhẹ, Vừa hoặc Nặng theo số phút ở các vùng nhịp tim cao; Rất nặng và Kiệt sức chỉ người dùng chọn, và câu trả lời của họ luôn được giữ.
- `coach.ts`: lời nhắc trong ngày và nhận xét tuần. Trong 48 giờ sau một trận, hoặc một buổi chạy không nhẹ hơn hẳn trận, chân được coi là chưa hồi, kể cả khi trận đó diễn ra cùng ngày. Tổng tuần luôn nói rõ có bao nhiêu buổi đủ số.
- `../body.ts`: nhịp tim tối đa theo tuổi (Tanaka), năng lượng khi nghỉ (Mifflin-St Jeor) và xu hướng cân nặng (ít nhất 3 lần cân cách nhau từ 10 ngày).

## Ghi hiệp tập khi mất mạng

`src/lib/training/set-queue.ts` cất mỗi thay đổi vào `localStorage` trước rồi mới gửi. Chưa gửi được thì giữ lại, gửi khi có mạng hoặc ở lần mở app sau. Hiệp thiếu số kí không được gửi, và số đã lưu trên server giữ nguyên.

## Thông báo

- `vercel.json` khai báo một Vercel Schedule gọi `/api/reminders` mỗi giờ từ 5 đến 22 giờ, giờ Việt Nam. Trên gói Hobby, Vercel có thể gọi trễ tối đa 15 phút.
- `src/lib/push/reminders.ts` quyết định nhắc gì: việc đã làm rồi thì không nhắc, mỗi loại tối đa một lần mỗi ngày. Đang ốm hoặc nghỉ từ ba ngày liền thì chỉ còn tổng kết tuần.
- Cặp khóa VAPID do app tự sinh ở lần dùng đầu và lưu trong bảng `app_state`.
- iPhone chỉ nhận thông báo khi app được mở từ Màn hình chính (iOS 16.4 trở lên) và người dùng tự bấm "Bật thông báo".

## Claude phân tích

App không gọi AI. Claude chạy bên ngoài theo lịch, bằng gói của chủ app, và dùng `/api/coach`:

- `GET /api/coach` trả số liệu các tuần gần nhất, lịch tập và đề xuất của app cho hôm nay.
- `PUT /api/coach` nhận `{ "headline": "…", "points": [{ "tone": "good" | "watch" | "act", "text": "…" }] }`, tối đa 3 ý. Bản phân tích hiện ở trang Hôm nay. Bản đầu tiên trong ngày, và bản viết lại sau khi có số liệu mới, được gửi kèm thông báo. App nhớ bản đó viết cho mức tập nào; mức đổi (bấm "Tôi thấy mệt", nhập số trễ) thì trang Hôm nay ẩn nó đi, vẫn đọc lại được ở `/analyses`.
- `todayAnalysis` trong kết quả `GET` là bản đã viết hôm nay (hoặc `null`). `newNumbers: true` nghĩa là sau bản đó đã có thêm số liệu đồng hồ, trận đấu hoặc buổi chạy, nên cần đọc lại.

Cả hai cần header `Authorization: Bearer <mã>`. Tạo, đổi hoặc hủy mã trong Cài đặt, mục "Claude phân tích".

## Tab Coach

Tab Coach là app [Siết dáng](https://github.com/quydinhh/siet-dang) chạy ngay trong app này. Học viên vẫn dùng app Siết dáng riêng, không vào được app này.

- Nguồn duy nhất là `index.html` của repo `siet-dang`. Sửa ở đó, rồi chạy `npm run sync:coach -- <đường dẫn tới index.html>` để sinh lại `public/coach`. Không sửa tay trong `public/coach`.
- Phông chữ và hình người tập của tab Coach nằm ở `public/fonts` và `public/figures`, giống hệt file cùng tên bên `siet-dang`. Đổi một file thì đổi cả hai nơi và tăng số trong `CACHE` của `public/coach-sw.js`.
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
| `npm run test:e2e` | Test trên trình duyệt, xem mục dưới. |
| `npm run sync:coach` | Sinh lại `public/coach` từ repo `siet-dang`. |
| `npm run db:generate` | Sinh migration SQL từ `src/db/schema.ts`. |
| `npm run db:migrate` | Áp migration trong `drizzle/` vào database. |
| `npm run db:restore` | Tạo bảng và nạp file đã tải về vào một database trống. |

### Test trên trình duyệt

Các test trong `e2e/` mở bản build thật bằng Chromium: ghi hiệp tập, trận đấu, lịch tuần, đọc ảnh, đăng nhập, mất mạng, và mọi màn hình ở năm bề rộng. Test **xóa sạch database của nó** trước mỗi file, nên chỉ chịu chạy với database trên máy có tên kết thúc bằng `_e2e`.

Playwright không nằm trong `package.json`. Cài một lần, không ghi vào dự án:

```powershell
npm install --no-save playwright
npx playwright install chromium
```

Tạo một database trống tên `suckhoe_e2e` trên Postgres local, rồi:

```powershell
$env:E2E_DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5432/suckhoe_e2e"
npm run build
npm run test:e2e
```

## Cấu trúc

```
src/
  app/
    (app)/          Các trang sau đăng nhập: Hôm nay, Lịch tuần, Giáo án, Bài tập, Nhập số liệu, Tiến bộ, Cài đặt
    login/, setup/  Đăng nhập và thiết lập mật khẩu lần đầu
    api/health/     Health check (không chạm database)
    api/reminders/  Gửi các thông báo tới giờ
    api/coach/      Số liệu cho Claude đọc và nơi nhận bản phân tích
    api/export/     File JSON chứa toàn bộ dữ liệu, chỉ khi đã đăng nhập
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
e2e/                Test trên trình duyệt, chỉ dùng số bịa
public/sw.js        Service worker: hiện thông báo, mất mạng thì hiện offline.html
public/offline.html Trang mất mạng. Sửa trang này thì tăng số `offline-v…` trong sw.js
public/coach/       Tab Coach, sinh bởi scripts/sync-coach.mjs
public/coach-sw.js  Service worker của tab Coach: bản offline và thông báo cho PT
public/exercises/   Hình bài tập: `<id>.webp` chuyển động, `-still` một khung, `-thumb` ảnh vuông nhỏ
scripts/migrations.mjs Phần chung của hai script dưới: chạy migration và báo khi có cái bị bỏ qua
scripts/migrate.mjs Chạy migration và mở thời hạn /setup khi chưa có mật khẩu
scripts/restore.mjs Nạp file đã tải về vào database trống. Thêm bảng mới thì sửa cả đây lẫn src/lib/export.ts
```

## Bảo mật

- Mật khẩu băm bằng scrypt (`node:crypto`), không lưu dạng thô.
- Phiên là JWT ký HS256 trong cookie `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 90 ngày. Khóa ký lấy từ `SESSION_SECRET`, hoặc do app tự sinh và lưu trong bảng `app_state` (ai đọc được database thì vốn đã đọc được toàn bộ dữ liệu).
- Còn dưới 30 ngày thì mở app là phiên tự gia hạn. Phiên đã hết thì lần lưu nhận `401 signed-out`, app hiện ô mật khẩu ngay trên màn hình đang mở (`src/components/sign-in-again.tsx`, `POST /api/session`), số vừa nhập còn nguyên.
- Mỗi phiên mang số `session_version` trong `app_state`. "Đăng xuất mọi máy" và đổi mật khẩu tăng số này, nên cookie cũ trên máy khác hết hiệu lực ngay.
- `proxy.ts` chỉ là lớp chuyển hướng. Kiểm tra quyền thật nằm ở `requireOwner()` trong `src/lib/dal.ts`, gọi ở mọi trang và Server Action đọc hay ghi dữ liệu.
- Đăng nhập và thiết lập bị giới hạn 5 lần mỗi 15 phút theo địa chỉ, và 200 lần mỗi 15 phút tính chung. Địa chỉ đã bị chặn không làm tăng số tính chung, để người lạ khó khóa chủ app ở ngoài. Bộ đếm nằm trong bảng `rate_limits`, nên mọi instance serverless dùng chung.
- `next.config.ts` đặt Content-Security-Policy: trang chỉ chạy script và chỉ gửi dữ liệu trong chính app này. `'wasm-unsafe-eval'` và `blob:` là cho bộ đọc ảnh. Script inline vẫn được phép vì trang dựng sẵn của Next.js không gắn nonce được.
- `/api/coach` chỉ nhận mã kết nối tạo trong Cài đặt. Database chỉ giữ SHA-256 của mã, nên mã hiện đúng một lần.
- `/api/reminders` không cần đăng nhập: nó không nhận dữ liệu, không trả thông tin gì và gửi mỗi lời nhắc một lần mỗi ngày. Địa chỉ thiết bị nhận thông báo chỉ được chấp nhận nếu thuộc dịch vụ push của Apple, Google, Mozilla hoặc Microsoft.

## Deploy (Vercel + Neon)

Cấu hình nằm trong `vercel.json`:

- Build command: `npm test && npm run lint && npm run build && npm run db:migrate`, nên test, lint hay build hỏng thì bản đang chạy và database giữ nguyên. Unit test chạy với `DATABASE_URL` trống (`vitest.config.ts`), không chạm database thật. Test trình duyệt không chạy ở đây: chạy tay trước khi push. Bản cũ vẫn chạy thêm vài giây với database mới, vì vậy migration chỉ nên thêm cột hoặc bảng, không bỏ cột: bản sao đã tải về vẫn cần cột cũ để nạp lại. Hai lần deploy cùng lúc thì lần sau chờ lần trước migrate xong.
- Function chạy ở `sin1` (Singapore), cùng khu vực với database Neon.
- Chỉ nhánh production (`main`) được build. Các nhánh khác bị bỏ qua để bản preview không chạy migration vào database thật. Việc này do `scripts/vercel-ignore.mjs` quyết định theo `VERCEL_ENV`.

Trong Vercel chỉ cần đặt `DATABASE_URL` cho môi trường Production. Mỗi lần push lên `main` Vercel tự deploy.

## Lưu ý khi sửa code

- Next.js 16 bật Cache Components: mọi thành phần đọc cookie, `searchParams` hay database phải nằm trong `<Suspense>`. Xem `AGENTS.md` và tài liệu trong `node_modules/next/dist/docs/`.
- Next giữ các trang đã ghé ở trạng thái ẩn (Activity). Form dùng input uncontrolled cần `key` đổi theo dữ liệu, xem `src/app/(app)/checkin/page.tsx`.

## Ghi công

Hình bài tập trong `public/exercises` do dự án tự dựng bằng [Blender](https://www.blender.org) từ mẫu cơ thể người của [MakeHuman](https://static.makehumancommunity.org) (CC0).
