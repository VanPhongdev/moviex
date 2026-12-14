<div align="center">

<img src="docs/assets/moviex-banner.png" alt="MovieX — ảnh nhận diện điện ảnh" width="100%">

# MOVIEX

**BEYOND THE SCREEN**

*Dự án website xem phim trực tuyến.*

[Hướng dẫn User](docs/USER_GUIDE.md) · [Quản trị](docs/ADMIN_GUIDE.md) · [Đối chiếu SPEC](docs/REQUIREMENTS_TRACEABILITY.md) · [Kiểm thử local](docs/TEST_REPORT.md)

</div>

---

## 🎬 Giới thiệu

**MovieX** có API tài khoản, danh mục, quản trị nội dung và tài khoản, kiểm duyệt, thống kê, thông báo, xử lý media và phát MP4/HLS có phân quyền trên NestJS, Prisma và MySQL. Web React hỗ trợ Guest khám phá, tìm kiếm và xem chi tiết. Tài khoản đã xác minh có thể phát MP4/HLS, lưu phim, tiếp tục xem, chấm điểm, bình luận và quản lý hồ sơ. Khu vực /admin dùng chung tài khoản và API, có quản lý nội dung, media, người dùng, thông báo, cấu hình và nhật ký.

## Chạy local

Dùng Node.js 22 LTS từ 22.19.0 trong nhánh 22 hoặc Node 24 từ 24.15.0 trong nhánh 24, npm 10 trở lên và Git. Đã kiểm tra trên Windows với Node 22.19.0 và npm 10.9.3. Chạy ở thư mục chứa package-lock.json. Không cần cài CLI global.

### Windows PowerShell

```powershell
npm.cmd ci
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
if (!(Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
if (!(Test-Path apps/api/.env.test)) { Copy-Item apps/api/.env.test.example apps/api/.env.test }
```

### Linux và macOS

```sh
npm ci
test -e apps/api/.env || cp apps/api/.env.example apps/api/.env
test -e apps/web/.env || cp apps/web/.env.example apps/web/.env
test -e apps/api/.env.test || cp apps/api/.env.test.example apps/api/.env.test
```

## MySQL local và khởi động

Dùng MySQL 8.x từ 8.0.16 để thực thi CHECK, đã thử 8.4.7. Tại root, mở MySQL client bằng tài khoản quản trị local có quyền tạo DB, nhập mật khẩu khi được hỏi. Nếu mysql.exe ngoài PATH, dùng Workbench mở và chạy [create-databases.sql](apps/api/prisma/create-databases.sql) hoặc dùng đường dẫn đầy đủ trong PowerShell.

```sh
mysql -h 127.0.0.1 -u root -p
```

Trong MySQL client chạy lệnh sau từ thư mục repo.

```sql
SOURCE apps/api/prisma/create-databases.sql
SELECT VERSION();
```

Tạo hai tài khoản local trong Workbench với mật khẩu riêng. Giới hạn quyền DDL và DML vào đúng schema. Cấp moviex_app quyền trên moviex_dev và moviex_shadow, moviex_tester chỉ trên moviex_test. Không dùng root trong app. Sửa REPLACE_ME trong apps/api/.env và apps/api/.env.test. Nếu đã có env từ bước 01, bổ sung thủ công các biến thiếu theo file mẫu. Mã hóa phần mật khẩu theo percent-encoding, không thêm query hoặc fragment. Chỉ dùng localhost hoặc 127.0.0.1. Tên user gồm chữ ASCII, số, gạch dưới hoặc gạch ngang, tối đa 32 ký tự.

Trong Workbench, dùng Administration → Users and Privileges → Add Account. Đặt Limit to Hosts Matching là 127.0.0.1 cho kết nối TCP cùng địa chỉ. Trong Account Limits nhập 0 cho các ô số trống, kể cả Max Queries. Dùng Schema Privileges → Add Entry → Selected schema để chọn từng DB. Cấp SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP và REFERENCES trên các schema được phân công. Không cấp quyền toàn máy chủ. Kiểm tra bằng kết nối riêng từng tài khoản và `SELECT CURRENT_USER(), VERSION();`. Lỗi Access denied cần đối chiếu host, tài khoản và mật khẩu trước khi sửa quyền.

Nếu dùng mysql CLI trên Linux/macOS hoặc PowerShell thay Workbench, tạo tài khoản mới trong phiên quản trị cục bộ. Nếu tài khoản đã tồn tại, kiểm tra quyền hiện có trước.

```sql
CREATE USER 'moviex_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'moviex_tester'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON `moviex\_dev`.* TO 'moviex_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON `moviex\_test`.* TO 'moviex_tester'@'127.0.0.1';
```

Cú pháp sinh mật khẩu yêu cầu MySQL 8.0.18 trở lên. Giữ kết quả riêng, mã hóa phần password trong URL và không chia sẻ màn hình. Chỉ thêm quyền schema shadow khi cần tạo migration.

| Biến | Tệp | Database bắt buộc |
|---|---|---|
| DATABASE_URL | apps/api/.env | moviex_dev |
| TEST_DATABASE_URL | apps/api/.env.test | moviex_test |
| SHADOW_DATABASE_URL | apps/api/.env | moviex_shadow, chỉ khi tạo migration mới |

Các biến đã có trong shell ưu tiên hơn tệp. Không đưa URL và secret vào Git, log, biến VITE_* hay chat. Sau khi cấu hình, chạy từ root trên cả hai hệ điều hành.

```sh
npm run auth:keys
npm run db:validate
npm run db:generate
npm run db:migrate
npm run db:status
npm run db:drift
npm run db:seed
npm run dev
```

npm ci tự sinh client. Chạy lại db:generate khi schema thay đổi. db:migrate dùng Prisma migrate deploy để áp dụng lịch sử SQL đã commit vào MySQL local, không reset. Nếu DB đã có bảng ngoài lịch sử migration, dừng để kiểm tra trước khi áp dụng.

Mở [MovieX](http://localhost:5173), [health](http://127.0.0.1:3000/api/v1/health) và [Swagger](http://127.0.0.1:3000/api/docs). Nest có thể sẵn sàng sau Vite vài giây. Nếu thấy lỗi, chờ Nest báo khởi động xong rồi nhấn **Thử lại**. [Trang kiểm tra kết nối](http://localhost:5173/health) kiểm tra lại mỗi 30 giây khi tab hoạt động. Dừng bằng Ctrl+C.

Muốn chạy riêng, mở hai terminal tại root và dùng `npm run dev:api` cùng `npm run dev:web`. Trên PowerShell có thể thay npm bằng npm.cmd cho mọi lệnh.

## Cấu hình

Nếu PowerShell báo `Unable to connect to the remote server`, kiểm tra terminal chạy `npm run dev`. Chờ dòng `Nest application successfully started` rồi mở terminal thứ hai và chạy lệnh sau. Vite có thể mở cổng 5173 trước khi Nest mở cổng 3000. Sau khi sửa .env, khởi động lại tiến trình dev.

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/health/ready"
```

API cần DATABASE_URL. Kiểm tra [readiness](http://127.0.0.1:3000/api/v1/health/ready) riêng. HTTP 503 khi không đọc được SystemSetting, hãy kiểm tra kết nối, quyền và migration. npm workspaces chạy từng app từ thư mục của app đó.

| Tệp | Loader | Giá trị mặc định |
|---|---|---|
| apps/api/.env | Nest ConfigModule, kiểm tra Zod | PORT=3000, WEB_ORIGIN=http://localhost:5173 |
| apps/web/.env | Vite loadEnv trong vite.config.ts | WEB_PORT=5173, API_PORT=3000 |

Nếu cổng bận, đổi PORT cùng API_PORT và đổi WEB_PORT cùng cổng trong WEB_ORIGIN. Dùng đúng origin, không thêm dấu / cuối. Khởi động lại cả hai app. Vite chuyển /api và /media tới 127.0.0.1 trên API_PORT. Khi gặp lỗi, kiểm tra health trực tiếp rồi [health qua proxy](http://localhost:5173/api/v1/health).

## Seed

Seed thêm 12 phim hư cấu, 9 thể loại, 3 quốc gia, 6 người, 3 banner và 3 thiết lập. Với 10 phim mẫu công khai, seed cập nhật mô tả mặc định cũ nếu ID, slug và tiêu đề còn khớp, bổ sung liên kết thể loại cho các phim còn giữ mô tả mẫu. Không tạo nguồn phát. Ảnh thật được ưu tiên, phim mẫu thiếu poster dùng ảnh tạo riêng có nhãn Minh họa. Bản sao banner gốc dùng cho Ga cuối trên mây.

Để tạo Admin đã xác minh, đặt cả SEED_ADMIN_EMAIL và SEED_ADMIN_PASSWORD trong apps/api/.env trước khi chạy db:seed, sau đó bỏ hai biến. Dùng mật khẩu ngẫu nhiên ít nhất 12 ký tự, tối đa 72 byte UTF-8, đặt trong dấu nháy nếu có #. Bỏ trống cả hai để chỉ seed catalog. Email Admin có sẵn giữ nguyên mật khẩu. Email thuộc User làm seed thất bại, không tự nâng quyền.

## Tài khoản và thư local

Sau khi tạo cả hai tệp env của API, chạy `npm run auth:keys` từ root. Lệnh chỉ bổ sung biến thiếu hoặc dòng trống theo mẫu. AUTH_ACCESS_SECRET ký JWT, AUTH_REFRESH_SECRET dùng cho HMAC của refresh, OUTBOX_SECRET mã hóa thư. Mỗi môi trường có ba khóa ngẫu nhiên riêng. Giữ khóa trong file local. Không chia sẻ file, token hoặc ảnh chụp có mật khẩu. Đổi khóa sẽ làm mất hiệu lực token tương ứng hoặc khiến thư cũ không thể giải mã.

1. Khởi động bằng `npm run dev`. Mở [Swagger qua Vite](http://localhost:5173/api/docs) để Origin của trình duyệt trùng WEB_ORIGIN. Với công cụ HTTP, gửi Origin đúng như trong [hợp đồng](docs/API_CONTRACT.md).
2. Gọi POST /api/v1/auth/register với displayName, email, password. Hộp thư dev nằm trong storage/dev-mail, mỗi thư là một file .mail mã hóa. Không có SMTP, endpoint đọc thư hoặc email gửi ra ngoài. Với PowerShell, dùng `Get-ChildItem storage/dev-mail -Filter *.mail | Sort-Object LastWriteTime -Descending` để tìm tên file vừa tạo. Trên Linux/macOS dùng `ls -t storage/dev-mail`.
3. Chạy `npm run mail:copy -- TEN_FILE.mail` tại root với tên thật, không kèm thư mục. Lệnh chép liên kết vào clipboard local qua clip.exe trên Windows, pbcopy trên macOS hoặc xclip trên Linux. Dán vào trình duyệt, nhấn xác nhận, rồi xóa clipboard và lịch sử clipboard nếu có. Chỉ dùng khi clipboard không đồng bộ ra ngoài. Thêm đối số `token` để chỉ sao chép phần token khi thử API thủ công.
4. Gọi POST /api/v1/auth/login. Access token dùng cho nút Authorize (Bearer), refresh do trình duyệt quản lý. Sau mỗi refresh phải thay access cũ. Không lưu trong localStorage. Thử GET /api/v1/users/me, sửa hồ sơ, kiểm tra phiên và logout theo contract. Các API cookie yêu cầu cùng Origin, tránh trộn localhost với 127.0.0.1.
5. Với POST /api/v1/auth/forgot-password, mở liên kết mới nhất và nhập mật khẩu mới hai lần. Phản hồi 202 không xác nhận tài khoản tồn tại. Nếu hộp thư không ghi được, kiểm tra log lỗi chung của Nest. Không gửi lại trong vòng 60 giây. Liên kết xác minh có hạn 60 phút, reset 15 phút.

Tài khoản Admin tạo qua seed như trên. GET /api/v1/test/admin chỉ có trong app test, không mở trên máy chủ dev. Lệnh `npm run test:db` kiểm tra Guest, User, Admin bằng tài khoản test ngẫu nhiên và adapter thư trong RAM.

## Khám phá và xem phim trên web

1. Sau khi chuẩn bị env và MySQL, chạy `npm run db:seed` và `npm run media:sample` theo [hướng dẫn FFmpeg](docs/MEDIA_LOCAL.md). Bỏ qua tạo clip nếu chỉ muốn xem danh mục. Chạy `npm run dev` rồi truy cập đúng WEB_ORIGIN, mặc định [localhost:5173](http://localhost:5173).
2. Mở [Đăng ký](http://localhost:5173/register), dùng email riêng và mật khẩu ít nhất 12 ký tự, tối đa 72 byte UTF-8. Thực hiện bước sao chép liên kết từ hộp thư local ở trên rồi xác minh và đăng nhập. Có thể yêu cầu gửi lại ở /resend-verification.
3. Tìm “Ga cuối trên mây” hoặc “Mùa gió ngược”. Nhấn dấu cộng để lưu phim. Xem ngay chỉ xuất hiện khi API có tập phát được. Clip mẫu là hình kiểm thử kèm âm thanh tự tạo. Tạm dừng rồi mở /history để kiểm tra tiến độ. Khi đã xem ít nhất 90%, lần phát tiếp bắt đầu từ đầu.
4. Trình phát dùng thanh điều khiển trình duyệt cho âm lượng, thanh thời gian, toàn màn hình và phụ đề. Chọn MP4, Auto HLS hoặc mức phân giải thực nếu được hỗ trợ. Phím K hoặc Space phát/dừng, ← → tua 10 giây, M bật/tắt tiếng, F toàn màn hình, T chế độ rạp. Nút PiP phụ thuộc trình duyệt. Tự chuyển tập cần người xem bật, tập kế tiếp tự phát tắt tiếng. Nếu có xung đột tiến độ, tải lại để nhận bản lưu của thiết bị khác.
5. /profile quản lý hồ sơ, tùy chọn, phiên và mật khẩu. /my-list, /notifications và /history yêu cầu đăng nhập. Điều khoản và quyền riêng tư chỉ hiển thị nội dung đã cấu hình. Quản trị viên dùng /admin hoặc Swagger.

## Kiểm tra từ root

```sh
npm run lint
npm run typecheck
npm run build
npm test
npm run test:db
npm run test:media
npm run test:viewer
npm run test:admin
npm audit
```

Build tạo apps/api/dist và apps/web/dist. npm test dùng Jest cho unit, node:test + Supertest cho HTTP, Vitest + Testing Library cho React và cổng loopback đóng để kiểm tra 503. npm run test:db dùng riêng TEST_DATABASE_URL, chạy db:test:migrate, status, diff và kiểm thử thật. DB test giữ seed và Admin kiểm thử có mật khẩu ngẫu nhiên. Fixture tương tác rollback, tài khoản kiểm thử auth được dọn theo ID. Không có lệnh reset.

Chạy các bộ test DB, media, viewer và admin lần lượt. `npm run test:viewer` build React, kiểm tra migration moviex_test, chạy Vite preview ở 127.0.0.1:5189 và Nest cổng tạm, dùng Chrome headless qua Playwright Core. Cần FFmpeg, FFprobe và Chrome, đặt CHROME_PATH nếu khác đường dẫn mặc định Windows. Test giữ seed, dùng email ngẫu nhiên, thư xác minh và reset mã hóa trong storage/mail-test-<UUID>, clip riêng và dọn fixture theo ID. Ảnh kiểm tra trang chủ nằm trong apps/api/dist, không đưa vào Git.

Chạy từng lệnh và dừng khi có lỗi. Trên macOS có thể dùng `export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`, Linux dùng `export CHROME_PATH="$(command -v google-chrome)"` nếu đã cài Chrome. Trên PowerShell đặt `$env:CHROME_PATH` nếu trình duyệt ở vị trí khác. Cần bản hỗ trợ H.264 và AAC. Không chạy hai bộ tích hợp đồng thời trên cùng moviex_test. Nếu gặp xung đột fixture hoặc schema lạ, kiểm tra DB và quyền thay vì reset.

## Thử API danh mục

Sau khi migrate, seed và chạy API local, mở [danh sách phim](http://127.0.0.1:3000/api/v1/movies), [phim mẫu](http://127.0.0.1:3000/api/v1/movies/demo-movie-0) hoặc [banner đang bật](http://127.0.0.1:3000/api/v1/banners/active). Ví dụ PowerShell để kiểm tra phân trang và trạng thái phát

```powershell
$page = Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/movies?sort=latest&limit=3'
$page.items | Select-Object title, slug, availability, playable
```

Trong [Swagger](http://127.0.0.1:3000/api/docs), dùng access token của Admin local qua Authorize để thử các route `/admin`. Tạo phim sẽ lưu nháp. Dùng preview theo ID trước khi publish, sau đó đọc chi tiết công khai theo slug. Xem [hợp đồng và ví dụ JSON](docs/API_CONTRACT.md#danh-mục-phim). Metadata thiếu tập công khai có nguồn hợp lệ trả `PENDING` và `playable=false`.

`npm run test:db` bao gồm kiểm thử catalog bằng Supertest trên moviex_test. Bộ test tạo và dọn dữ liệu riêng, kiểm tra quyền, giao dịch, lịch banner, hoán đổi tập, tìm kiếm và xếp hạng.

## Tạo và thử video local

Sau khi cấu hình database dev/test và khóa local, chuẩn bị FFmpeg và FFprobe trong PATH, storage/tools hoặc qua FFMPEG_PATH và FFPROBE_PATH. Xem [hướng dẫn media](docs/MEDIA_LOCAL.md) và [API phát video](docs/API_CONTRACT.md#media-và-phát-video). Lệnh từ root cho Windows PowerShell, Linux và macOS

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run media:sample
npm run test:media
npm run dev
```

Hai tập mẫu `demo-movie-0-episode-0` và `demo-movie-1-episode-1` dùng clip FFmpeg tự tạo. Gọi POST /api/v1/episodes/:id/playback bằng Bearer qua cùng host với web rồi dùng cookie HttpOnly để tải video. Không lưu token trong URL. Bộ test riêng dùng MySQL test và Chrome headless (CHROME_PATH nếu cần). Tệp media và công cụ portable nằm trong storage, không đi cùng Git.

## Thử API cá nhân hóa

Khi cập nhật từ nhánh media, dừng API rồi chạy từ root trên PowerShell, Linux hoặc macOS

```sh
npm run db:generate
npm run db:migrate
npm run test:db
npm run test:media
npm run dev
```

Không có dependency hoặc biến môi trường mới. Trên database mới, chạy seed và tạo clip theo [hướng dẫn media](docs/MEDIA_LOCAL.md) trước khi thử lưu tiến độ. Không cần reset DB. Bộ test tạo dữ liệu riêng trên moviex_test.

Trong [Swagger](http://127.0.0.1:3000/api/docs), dùng Authorize với access token của tài khoản đã xác minh. Có thể đăng nhập bằng POST /api/v1/auth/login qua cùng origin của web. Không đưa token vào URL, Git hoặc localStorage.

1. PUT /api/v1/users/me/bookmarks/demo-movie-1 rồi GET /api/v1/users/me/bookmarks để kiểm tra danh sách yêu thích. PUT lặp lại vẫn chỉ có một phim.
2. GET /api/v1/users/me/history/demo-movie-1-episode-1 và lấy revision. PUT cùng đường dẫn với seconds và revision vừa đọc. Kiểm tra GET /api/v1/users/me/continue-watching từ phiên khác của cùng tài khoản.
3. GET /api/v1/users/me/recommendations, /api/v1/users/me/stats và /api/v1/users/me/notifications. Kiểm tra tùy chọn nhận thông báo trong GET /api/v1/users/me.

Xem [API và ví dụ](docs/API_CONTRACT.md#cá-nhân-hóa-và-tương-tác) cho điểm, bình luận, báo cáo, hộp thông báo và xử lý 409 khi tiến độ thay đổi. Các màn hình cá nhân hóa đọc và ghi qua API, còn thao tác kiểm duyệt và lên lịch thuộc API Admin.

## API quản trị local

Dùng cấu hình MySQL, tài khoản Admin seed và khóa local ở trên. Bước này dùng lại ba migration hiện có. Không cần thêm biến môi trường hay dịch vụ gửi thư.

1. Từ thư mục gốc chạy `npm run dev`. Mở [Swagger](http://127.0.0.1:3000/api/docs) và dùng Authorize với access token Admin. Xem [hợp đồng quản trị](docs/API_CONTRACT.md#quản-trị-nâng-cao).
2. Kiểm tra GET /api/v1/admin/dashboard và /api/v1/admin/audit-logs. Dùng UTC có Z khi lọc ngày. GET /api/v1/settings/public không cần đăng nhập.
3. Muốn thử thông báo, dùng POST /api/v1/admin/notifications với userIds của tài khoản thử nghiệm, rồi POST /api/v1/admin/notifications/:id/schedule với scheduledAt tương lai. Bỏ userIds sẽ chọn tất cả. Để Nest chạy, kiểm tra lại state và GET /api/v1/admin/notifications/:id/deliveries. FAILED có thể retry sau khi xử lý nguyên nhân. Không gửi email.
4. Khi bảo trì, đăng nhập Admin và PATCH /api/v1/admin/settings với `{"MAINTENANCE":false}`. Nếu không thể vào API, mở Workbench trên MySQL local, kiểm tra đúng moviex_dev rồi chỉ tắt cờ này. Sửa trực tiếp trong Workbench sẽ không sinh audit API.

```sql
SELECT `key`, `value` FROM moviex_dev.SystemSetting WHERE `key` = 'MAINTENANCE';
UPDATE moviex_dev.SystemSetting SET `value` = CAST('false' AS JSON), updatedAt = UTC_TIMESTAMP(3)
WHERE `key` = 'MAINTENANCE' AND JSON_TYPE(`value`) = 'BOOLEAN';
```

Kiểm thử lần lượt `npm run test:db` và `npm run test:media` trên moviex_test biệt lập. Không để API khác dùng chung DB test khi chạy. Bài kiểm thử Admin cuối cần không có Admin hoạt động ngoài fixture seed integration-admin@example.invalid. Bài scheduler cần hàng đợi không có lịch chờ sẵn. Test tạm đổi vai trò fixture seed, cờ cấu hình và khôi phục khi kết thúc bình thường.

## Quản trị trên trình duyệt

Chạy `npm ci` nếu vừa cập nhật lockfile, kiểm tra cấu hình MySQL và Admin seed ở trên, rồi chạy `npm run dev`. Mở [trang quản trị](http://localhost:5173/admin) bằng cùng host đã cấu hình WEB_ORIGIN. Đăng nhập bằng tài khoản ADMIN đã xác minh. Tài khoản USER nhận 403. Quản trị vẫn truy cập được trong chế độ bảo trì.

1. Trong Phim, tạo bản nháp và gắn ảnh hợp lệ. Phim lẻ có tập 0 tự tạo. Với phim bộ, tạo mùa và tập trong hai mục tương ứng. Phần Xem / sửa liên kết trực tiếp tới nguồn từng tập.
2. Trong Kho media, chọn tập, tải MP4 có quyền và đợi FFmpeg. Thanh tải chỉ đo byte gửi. Kiểm tra trạng thái READY, phát thử, gắn WebVTT, sau đó công khai tập, mùa phim bộ và phim. Xem [giới hạn media](docs/MEDIA_LOCAL.md). Tệp đã tải có thể còn trong kho khi bỏ sửa, chỉ xóa được tệp hết tham chiếu.
3. Banner chỉ chọn phim đang công khai. Giờ lên lịch banner và thông báo là GMT+7. Tổng quan dùng ngày UTC và loại trừ ngày kết thúc. Khi thử thông báo, chỉ chọn tài khoản thử và mở Lịch sử giao để kiểm tra kết quả.
4. Chạy riêng `npm run test:admin` sau các bộ DB, media và viewer. Cần moviex_test riêng không có lịch chờ, Chrome (CHROME_PATH hoặc đường dẫn Windows mặc định), FFmpeg, FFprobe và cổng 5190 trống. Bài kiểm thử dùng Vite preview, Nest cổng động và tài khoản tạm, tự dọn dữ liệu do bài kiểm thử tạo.

## Tài liệu bàn giao

[SRS](docs/SRS.md) · [Phân quyền](docs/ROLE_PERMISSION_MATRIX.md) · [Kiến trúc](docs/ARCHITECTURE.puml) · [Ca sử dụng](docs/USE_CASES.puml) · [Lớp](docs/CLASSES.puml) · [Hoạt động](docs/ACTIVITY.puml) · [Xác thực](docs/SEQUENCE_AUTH.puml) · [Xem phim](docs/SEQUENCE_WATCH.puml) · [Xuất bản](docs/SEQUENCE_PUBLISH.puml) · [Báo cáo kiểm thử](docs/TEST_REPORT.md)

## Thay đổi schema

1. Cập nhật schema.prisma và bật SHADOW_DATABASE_URL trỏ riêng vào moviex_shadow. Prisma có thể làm sạch shadow, không lưu dữ liệu cần giữ ở đó.
2. Từ apps/api, chạy `npm exec -- prisma migrate dev --create-only --name ten_thay_doi`. Nếu Prisma đề nghị reset, từ chối và điều tra drift. Không sửa migration đã áp dụng.
3. Rà soát SQL, CHECK, FK, chỉ mục và ảnh hưởng dữ liệu. Từ root chạy lại các lệnh db:validate, db:generate, db:migrate, db:status, db:drift. Mã diff 2 báo khác biệt, 1 báo lỗi. Kiểm tra CHECK riêng bằng test vì diff chỉ bao phủ cấu trúc Prisma hỗ trợ.
4. Chạy `npm run db:docs`, cập nhật diễn giải ràng buộc trong prisma/docs.mjs nếu cần, chạy lại test và commit cả migration, schema, test, tài liệu. Không commit client sinh tự động.

[ERD](docs/DB_ERD.puml) · [Từ điển](docs/DB_DICTIONARY.md) · [Trạng thái](docs/PHASE_STATUS.md) · [API](docs/API_CONTRACT.md) · [Quyết định](docs/DECISIONS.md) · [Yêu cầu](docs/SRS.md) · [Quyền](docs/ROLE_PERMISSION_MATRIX.md) · [Lộ trình](docs/ROADMAP.md) · [Kiến trúc](docs/ARCHITECTURE.puml)

<div align="center">

**MovieX — Beyond the screen.**

</div>
