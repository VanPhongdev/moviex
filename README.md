<a id="moviex"></a>

<h1 align="center">MovieX</h1>

<p align="center"><strong>Khám phá phim, xem trực tuyến và tiếp tục từ lần xem trước</strong></p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-202e40?logo=react">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&amp;logoColor=white">
  <img alt="NestJS 12" src="https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&amp;logoColor=white">
  <img alt="MySQL 8" src="https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&amp;logoColor=white">
  <img alt="Prisma 7" src="https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&amp;logoColor=white">
  <img alt="FFmpeg 9.1" src="https://img.shields.io/badge/FFmpeg-9.1-007808?logo=ffmpeg&amp;logoColor=white">
</p>

<p align="center">
  <a href="#quick-start">Chạy nhanh</a> ·
  <a href="#features">Tính năng</a> ·
  <a href="#architecture">Kiến trúc</a> ·
  <a href="#setup">Cài đặt</a> ·
  <a href="#demo">Xem thử</a> ·
  <a href="#tests">Kiểm thử</a> ·
  <a href="#fix">Xử lý lỗi</a> ·
  <a href="#docs">Tài liệu</a>
</p>

<p align="center">
  <img src="docs/assets/moviex-home-bunny-banner.png" alt="Trang chủ MovieX với Big Buck Bunny ở mục Phim nổi bật và các phim demo ở hàng Thịnh hành" width="100%">
</p>

MovieX chạy trên máy cá nhân. Khách có thể xem bốn phim ngắn và ba tập *Caminandes* sau khi [cài bộ phim demo](#demo). Khi đăng nhập, bạn có thể lưu phim và tiếp tục từng tập trên thiết bị khác dùng cùng tài khoản.

Ảnh trên chụp trang chủ với banner *Big Buck Bunny* được bật trong CMS local. Bộ cài demo tạo phim và poster. Để có banner như hình, chọn *Big Buck Bunny* trong mục quản trị banner, thêm ảnh ngang và bật hiển thị. Khung hình trong banner trích từ *Big Buck Bunny* của Blender Foundation ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). [Nguồn và ghi công các phim trong ảnh](docs/OPEN_FILMS.md)

<a id="quick-start"></a>

## Chạy nhanh

**Lần đầu sau khi clone**, làm theo [hướng dẫn cài đặt](#setup) đến hết bước 3, sau đó [cài 7 video demo](#demo). Bạn có thể bỏ qua bước seed nếu chỉ muốn xem phim.

**Những lần sau**, bật MySQL Server rồi chạy tại thư mục gốc:

```sh
npm run dev
```

| Địa chỉ mặc định | Mục đích |
| --- | --- |
| [Trang chủ](http://localhost:5173) · [Quản trị](http://localhost:5173/admin) | Mở ứng dụng và đăng nhập |
| [Swagger UI](http://localhost:5173/api/docs) · [OpenAPI JSON](http://127.0.0.1:3000/api/docs-json) | Thử API qua Vite hoặc đọc đặc tả |
| [Health](http://127.0.0.1:3000/api/v1/health) · [Readiness](http://127.0.0.1:3000/api/v1/health/ready) | Kiểm tra riêng tiến trình API và kết nối MySQL |

Dùng `Ctrl+C` để dừng cả hai ứng dụng. Muốn xem log riêng, chạy `npm run dev:web` và `npm run dev:api` trong hai terminal.

<a id="features"></a>

## Tính năng

| Vai trò | Có thể làm gì? |
| --- | --- |
| **Khách** | Tìm phim, lọc danh mục, xem thông tin từng tập và phát các video có nút **Xem demo**. |
| **Người xem** | Phát MP4 hoặc HLS với phụ đề, lưu phim, xem tiếp trên thiết bị khác, chấm điểm, bình luận và nhận thông báo. |
| **Quản trị viên** | Biên tập phim và tập, chuyển mã video, lên lịch banner, kiểm duyệt nội dung, quản lý tài khoản và xem thống kê. |

<a id="architecture"></a>

## Kiến trúc

MovieX dùng npm workspaces và TypeScript strict. Vite chuyển tiếp `/api` và `/media` tới NestJS. API kiểm tra quyền trước khi cấp nguồn phát. MySQL lưu thông tin phim và tiến độ, còn video và phụ đề nằm trên ổ đĩa local.

| Thành phần | Công nghệ | Thư mục |
| --- | --- | --- |
| Giao diện | React 19, Vite, Tailwind CSS 4, Framer Motion, React Router | [apps/web](apps/web) |
| Dữ liệu và phiên | TanStack Query, Zustand, React Hook Form, Zod | [services](apps/web/src/services) · [features](apps/web/src/features) |
| API | NestJS 12, Passport, JWT, Swagger | [apps/api](apps/api) |
| Cơ sở dữ liệu | MySQL 8, Prisma 7 | [Schema và migration](apps/api/prisma) |
| Video | FFmpeg, FFprobe, HLS.js, WebVTT | [Media](apps/api/src/modules/media) |

<a id="setup"></a>

## Cài đặt lần đầu

**Yêu cầu** · Git, npm 10 trở lên, Node.js 22 từ 22.19.0 hoặc Node.js 24 từ 24.15.0 và MySQL 8.x từ 8.0.16. Cài thêm [FFmpeg và FFprobe](docs/MEDIA_LOCAL.md) để tạo clip mẫu hoặc xử lý video. Badge FFmpeg ghi phiên bản đã kiểm thử trên Windows.

### 1. Cài thư viện và tạo tệp cấu hình

Chạy từ thư mục chứa [package-lock.json](package-lock.json). Các lệnh dưới đây giữ nguyên tệp môi trường đã có. Trên PowerShell, có thể dùng `npm.cmd` thay cho `npm`.

**Windows PowerShell**

```powershell
npm.cmd ci
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
if (!(Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
if (!(Test-Path apps/api/.env.test)) { Copy-Item apps/api/.env.test.example apps/api/.env.test }
```

<details>
<summary><strong>Linux và macOS</strong></summary>

```sh
npm ci
test -e apps/api/.env || cp apps/api/.env.example apps/api/.env
test -e apps/web/.env || cp apps/web/.env.example apps/web/.env
test -e apps/api/.env.test || cp apps/api/.env.test.example apps/api/.env.test
```

</details>

### 2. Tạo cơ sở dữ liệu MySQL

Mở [create-databases.sql](apps/api/prisma/create-databases.sql) trong MySQL Workbench và chạy bằng tài khoản quản trị local. Tạo tài khoản riêng cho từng môi trường theo bảng dưới đây. Chỉ cấp quyền trên schema được phân công.

| Schema | Tài khoản gợi ý | Biến môi trường | Tệp |
| --- | --- | --- | --- |
| `moviex_dev` | `moviex_app` | `DATABASE_URL` | `apps/api/.env` |
| `moviex_test` | `moviex_tester` | `TEST_DATABASE_URL` | `apps/api/.env.test` |
| `moviex_shadow` | `moviex_app` | `SHADOW_DATABASE_URL` | `apps/api/.env`, chỉ khi tạo migration |

<details>
<summary>Phân quyền bằng MySQL Workbench</summary>

1. Mở **Administration → Users and Privileges → Add Account**. Chọn tên tài khoản, đặt mật khẩu riêng và nhập `127.0.0.1` tại **Limit to Hosts Matching**.
2. Trong **Account Limits**, nhập `0` vào các ô số đang trống, kể cả **Max Queries**.
3. Mở **Schema Privileges → Add Entry → Selected schema**. Cấp `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `INDEX`, `DROP` và `REFERENCES` trên đúng schema. Nhấn **Apply**.
4. Dùng kết nối riêng của từng tài khoản để kiểm tra với `SELECT CURRENT_USER(), VERSION();`.

</details>

<details>
<summary>Tạo database và tài khoản bằng MySQL CLI</summary>

Mở MySQL client từ thư mục gốc dự án.

```sh
mysql -h 127.0.0.1 -u root -p
```

Chạy các lệnh sau trong MySQL. Cú pháp sinh mật khẩu cần MySQL 8.0.18 trở lên. Lưu mật khẩu vừa tạo ở nơi riêng tư. Nếu tài khoản đã tồn tại, kiểm tra quyền hiện có và bỏ qua lệnh tạo tương ứng.

```sql
SOURCE apps/api/prisma/create-databases.sql
CREATE USER 'moviex_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'moviex_tester'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON `moviex\_dev`.* TO 'moviex_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON `moviex\_test`.* TO 'moviex_tester'@'127.0.0.1';
```

</details>

### 3. Kết nối ứng dụng

Trong `apps/api/.env` và `apps/api/.env.test`, thay `REPLACE_ME` bằng mật khẩu MySQL tương ứng đã mã hóa theo percent-encoding. Chỉ dùng `127.0.0.1` hoặc `localhost`. Biến trong terminal được ưu tiên hơn tệp.

```sh
npm run auth:keys
npm run db:validate
npm run db:migrate
npm run db:status
npm run db:drift
```

`npm ci` tự sinh Prisma Client. Chạy `npm run db:generate` khi schema thay đổi. Lệnh `auth:keys` tạo các khóa còn thiếu trong cả hai tệp API. Migration áp dụng lịch sử SQL đã commit. Nếu phát hiện schema lạ, dừng để kiểm tra trước khi tiếp tục.

> [!IMPORTANT]
> Không dùng tài khoản MySQL root trong ứng dụng. Giữ mật khẩu, khóa và URL kết nối trong tệp local. Không đưa chúng vào Git hoặc biến `VITE_*`. Các bài kiểm thử tích hợp chỉ được dùng `moviex_test` riêng biệt.

<a id="seed"></a>

### Seed tùy chọn cho quản trị và thử nghiệm

Nếu chỉ muốn xem bộ phim mở, sau khi chạy migration hãy chuyển thẳng đến [Xem thử](#demo). Chạy seed bên dưới khi cần danh mục hư cấu để thử CMS hoặc cần khởi tạo tài khoản Admin.

**Nếu cần đăng nhập Admin**, đặt cả `SEED_ADMIN_EMAIL` và `SEED_ADMIN_PASSWORD` trong `apps/api/.env` trước khi chạy lệnh dưới đây. Dùng mật khẩu ngẫu nhiên từ 12 ký tự đến 72 byte UTF-8. Bỏ hai biến sau khi tạo tài khoản. Để trống cả hai nếu chỉ cần danh mục.

```sh
npm run db:seed
```

Trên database trống, seed tạo 12 phim hư cấu, 9 thể loại, 3 quốc gia, 6 nghệ sĩ và 3 banner. Chạy lại giữ nguyên mật khẩu Admin hiện có và trạng thái xóa mềm của phim. Nếu cần dùng lại phim mẫu đã gỡ, hãy khôi phục và công khai phim trong CMS.

<a id="demo"></a>

## Xem thử

### Cài phim mở để xem ngay sau khi clone

[Nguồn phim, tác giả và giấy phép phân phối của từng bản](docs/OPEN_FILMS.md)

Sau [bước kết nối ứng dụng](#setup), chuẩn bị [FFmpeg và FFprobe](docs/MEDIA_LOCAL.md), khoảng 1,1 GB lưu lượng tải và vài GB đĩa trống. Dừng API local trước khi cài. Chạy lần lượt hai lệnh dưới đây từ thư mục gốc, đợi bộ cài báo đủ bảy video trước khi khởi động ứng dụng.

```sh
npm run demo:setup
npm run dev
```

Mở một trong năm trang phim dưới đây. Khách chọn **Xem demo**. Sau khi đăng nhập, nút phát hiển thị **Xem ngay** hoặc **Tiếp tục xem**.

| Danh mục | Phim |
| --- | --- |
| Phim lẻ | [Big Buck Bunny](http://localhost:5173/movie/big-buck-bunny) · [Sintel](http://localhost:5173/movie/sintel) · [Tears of Steel](http://localhost:5173/movie/tears-of-steel) · [Coffee Run](http://localhost:5173/movie/coffee-run) |
| Phim bộ | [Caminandes](http://localhost:5173/movie/caminandes) gồm một mùa với ba tập *Llama Drama*, *Gran Dillama* và *Llamigos*. |

Bộ cài tải từng bản phim từ Wikimedia Commons, kiểm tra kích thước và checksum, rồi tạo MP4 và HLS local. Thời gian cài phụ thuộc mạng và CPU. Git chứa danh sách nguồn, tác giả và giấy phép từng bản trong [bản kê phim](apps/api/scripts/open-films.ts). Trang chi tiết phim ghi công và nêu việc chuyển mã. Người clone chạy bộ cài trên máy mình. Sau khi cài, phát phim từ MovieX local không cần kết nối Wikimedia.

Quyền xem khách cho các bản đã cài nằm trong `storage/open-films/grants.json`, gắn với từng tập, asset và checksum. Giữ thư mục `storage` cùng database khi sao lưu. Nếu mất mạng, chạy lại cùng lệnh để tiếp tục từ phim chưa hoàn tất. Nếu máy tắt đột ngột và báo `EEXIST` ở `setup.lock`, kiểm tra bộ cài đã dừng rồi xóa riêng `storage/open-films/setup.lock`.

### Quyền xem và trình phát

`demo:setup` tự cấp quyền xem khách cho bảy video đã cài. Bạn có thể giữ `DEMO_RIGHTS_JSON=[]` trong `apps/api/.env`. Biến này dùng để [cấp quyền thủ công cho từng tập](docs/MEDIA_LOCAL.md#guest-demo). MovieX lưu lịch sử và tiến độ cho người đã đăng nhập.

Giao diện tối dùng Be Vietnam Pro tự lưu trong bản build, có [giấy phép OFL](apps/web/public/Be-Vietnam-Pro-LICENSE.txt). Chọn poster để xem nhanh, chọn tên phim để mở trang chi tiết. Người đã đăng nhập có thể tiếp tục tập đang xem ngay trên trang chủ. Trên điện thoại, mở **Bộ lọc** để chỉnh điều kiện tìm, nhấn từng điều kiện để bỏ. Trên máy tính, dừng chuột trên thẻ phim hoặc dùng Enter để mở bản xem trước. Trên màn hình cảm ứng, chạm vào ảnh để xem nhanh. Chọn **Áp dụng** sau khi chỉnh bộ lọc trên điện thoại.

Trình phát MovieX dùng video HTML, bắt đầu bằng MP4 và cho phép chọn HLS khi có nguồn phù hợp. Chọn **Tự phát tập sau** nếu muốn đếm ngược 5 giây khi kết thúc. Tốc độ, chất lượng mong muốn và phụ đề được giữ trong lúc chuyển tập. Xem [phím tắt và cách xử lý tiến độ chưa lưu](docs/USER_GUIDE.md#xem-và-tương-tác).

Top 10 và [Xem tất cả](http://localhost:5173/browse?feed=trending) cùng dùng cửa sổ 7 ngày. Mục Phổ biến tính toàn thời gian. Các bộ chọn quản trị lớn hỗ trợ tìm kiếm và phân trang. Khi có thay đổi chưa lưu, chọn ở lại để tiếp tục chỉnh sửa. Trình duyệt có thể hạn chế cảnh báo khi đóng tab.


### Clip thử nghiệm cho danh mục seed

Để thử phụ đề tiếng Việt với clip tổng hợp, chạy [seed](#seed) và kiểm tra hai phim *Ga cuối trên mây* và *Mùa gió ngược* đang công khai. Chuẩn bị [FFmpeg](docs/MEDIA_LOCAL.md) rồi chạy các lệnh sau.

```sh
npm run media:sample
npm run dev
```

Lệnh tạo mẫu dùng hình và âm thanh do FFmpeg sinh, kèm phụ đề tiếng Việt cho [Ga cuối trên mây](http://localhost:5173/movie/demo-movie-0) và tập đầu [Mùa gió ngược](http://localhost:5173/movie/demo-movie-1). Nút **Xem ngay** xuất hiện khi có nguồn phát công khai. Chỉ tải lên nội dung bạn có quyền sử dụng.

### Tài khoản và thư local

1. Mở [Đăng ký](http://localhost:5173/register). MovieX lưu thư xác minh đã mã hóa vào `storage/dev-mail`. Ứng dụng không gửi email ra ngoài.
2. Tìm tệp mới nhất bằng `Get-ChildItem storage/dev-mail -Filter *.mail | Sort-Object LastWriteTime -Descending` trên PowerShell hoặc `ls -t storage/dev-mail` trên Linux/macOS.
3. Mở terminal thứ hai và chạy `npm run mail:copy -- TEN_FILE.mail`. Thay tên tệp, bỏ phần đường dẫn. Dán liên kết vào trình duyệt, xác nhận rồi [đăng nhập](http://localhost:5173/login).
4. Mở phim, chọn **Xem ngay**, tạm dừng và kiểm tra [Lịch sử](http://localhost:5173/history). Phim đã xem ít nhất 90% sẽ phát lại từ đầu.

Liên kết xác minh có hạn 60 phút, liên kết đặt lại mật khẩu có hạn 15 phút. Chờ 60 giây trước khi yêu cầu gửi lại. Công cụ sao chép dùng `clip.exe`, `pbcopy` hoặc `xclip`. Chỉ dùng clipboard local và xóa liên kết sau khi dùng.

### Quản trị trên trình duyệt

Đăng nhập bằng [tài khoản Admin đã tạo](#seed) rồi mở [trang quản trị](http://localhost:5173/admin). Tạo phim nháp, chọn tập trong **Kho media**, tải MP4 và đợi trạng thái **Sẵn sàng** (`READY`). Phát thử trước khi công khai tập, mùa và phim. Xem [hướng dẫn quản trị](docs/ADMIN_GUIDE.md) để thiết lập banner, thông báo và kiểm duyệt.

<a id="tests"></a>

## Kiểm thử

Sau khi cập nhật lockfile, dùng `npm ci` ở thư mục gốc với phiên bản Node đã ghi ở trên. Kiểm tra bản build local bằng `npm run build`, chạy API như hướng dẫn và mở terminal khác chạy `npm run preview -w apps/web -- --port 5173 --strictPort` thay cho dev web. Giữ origin trùng WEB_ORIGIN. Vite preview áp CSP và từ chối nhúng iframe. Dev giữ cơ chế HMR riêng.


Chạy các lệnh tại thư mục gốc. Các báo cáo trong `reports/` chỉ lưu trên máy local và không đi kèm khi clone dự án.

```sh
npm run lint
npm run typecheck
npm run build
npm test
npm audit
```

| Lệnh tích hợp | Phạm vi |
| --- | --- |
| `npm run test:db` | Migration, kiểm tra schema, xác thực, danh mục, tương tác và phân quyền trên MySQL |
| `npm run test:media` | Upload, FFmpeg, MP4, HLS, phụ đề và quyền truy cập |
| `npm run test:viewer` | Hành trình người xem trên Chrome qua Playwright, cổng 5189 |
| `npm run test:admin` | Hành trình quản trị trên Chrome qua Playwright, cổng 5190 |

Chạy lần lượt trên `moviex_test`, không dùng chung với tiến trình khác. Các bài kiểm tra Admin cần hàng đợi không có lịch chờ và không có Admin hoạt động ngoài dữ liệu kiểm thử. Để chạy đủ các bài media và trình duyệt, cần FFmpeg, FFprobe và Chrome hỗ trợ H.264/AAC. Đặt `CHROME_PATH` trong `apps/api/.env.test` nếu Chrome nằm ngoài đường dẫn mặc định Windows.

<a id="fix"></a>

## Xử lý sự cố

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Web mở được nhưng chưa kết nối API | Chờ Nest khởi động, kiểm tra [health qua proxy](http://localhost:5173/api/v1/health) rồi nhấn **Thử lại**. |
| Readiness trả HTTP 503 | Kiểm tra dịch vụ MySQL, quyền đọc bảng `SystemSetting` và `npm run db:status`. |
| Cổng bận hoặc phiên đăng nhập bị từ chối | Đồng bộ `PORT` với `API_PORT`, `WEB_PORT` với cổng trong `WEB_ORIGIN`. Giữ cùng hostname, bỏ dấu `/` cuối origin và khởi động lại cả hai app. Xem [mẫu web](apps/web/.env.example). |
| Phim chưa có nguồn phát | Kiểm tra [hướng dẫn media](docs/MEDIA_LOCAL.md), trạng thái job và quyền công khai của tập. |

<details>
<summary>Kiểm tra kết nối từ Windows PowerShell</summary>

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/v1/health/ready"
```

Kết quả mong đợi là `status = ok`. Nếu PowerShell báo `Unable to connect to the remote server`, kiểm tra terminal chạy `npm run dev` và cổng API trước.

</details>

<details>
<summary>Thử API bằng Swagger và khôi phục khi bảo trì</summary>

Mở [Swagger qua Vite](http://localhost:5173/api/docs) để giữ đúng Origin. Sau khi gọi `POST /api/v1/auth/login`, dùng access token trong **Authorize**. Trình duyệt quản lý cookie refresh. Không lưu token trong URL hoặc localStorage.

Sau khi chạy `npm run demo:setup`, có thể thử với *Caminandes* và tập *Llama Drama*.

1. Gọi `PUT /api/v1/users/me/bookmarks/open-caminandes` hai lần. Kiểm tra `GET /api/v1/users/me/bookmarks` chỉ có một mục cho phim này.
2. Gọi `GET /api/v1/users/me/history/open-ep-llama-drama` để lấy `revision`. Gửi `PUT` đến cùng đường dẫn với `seconds` và `revision` vừa đọc. Kiểm tra `GET /api/v1/users/me/continue-watching` từ phiên khác của cùng tài khoản.
3. GET /api/v1/users/me/recommendations, /api/v1/users/me/stats và /api/v1/users/me/notifications. Kiểm tra tùy chọn nhận thông báo trong GET /api/v1/users/me.

Khi bảo trì, đăng nhập Admin và PATCH /api/v1/admin/settings với `{"MAINTENANCE":false}`. Nếu không thể vào API, mở Workbench trên MySQL local, kiểm tra đúng moviex_dev rồi chỉ tắt cờ này. Sửa trực tiếp trong Workbench sẽ không sinh audit API.

```sql
SELECT `key`, `value` FROM moviex_dev.SystemSetting WHERE `key` = 'MAINTENANCE';
UPDATE moviex_dev.SystemSetting SET `value` = CAST('false' AS JSON), updatedAt = UTC_TIMESTAMP(3)
WHERE `key` = 'MAINTENANCE' AND JSON_TYPE(`value`) = 'BOOLEAN';
```

</details>

<details>
<summary>Thay đổi schema và tạo migration mới</summary>

1. Cập nhật schema.prisma và bật SHADOW_DATABASE_URL trỏ riêng vào moviex_shadow. Prisma có thể làm sạch shadow, không lưu dữ liệu cần giữ ở đó.
2. Từ apps/api, chạy `npm exec -- prisma migrate dev --create-only --name ten_thay_doi`. Nếu Prisma đề nghị reset, từ chối và điều tra drift. Không sửa migration đã áp dụng.
3. Rà soát SQL, CHECK, FK, chỉ mục và ảnh hưởng dữ liệu. Từ root chạy lại các lệnh db:validate, db:generate, db:migrate, db:status, db:drift. Mã diff 2 báo khác biệt, 1 báo lỗi. Kiểm tra CHECK riêng bằng test vì diff chỉ bao phủ cấu trúc Prisma hỗ trợ.
4. Chạy `npm run db:docs`, cập nhật diễn giải ràng buộc trong prisma/docs.mjs nếu cần, chạy lại test và commit cả migration, schema, test, tài liệu. Không commit client sinh tự động.

</details>

## Phạm vi bàn giao

MovieX chạy local với MySQL và kho media trên máy. Khi chuyển máy, sao lưu đồng bộ database, video, poster và tệp quyền xem khách. Xem [kịch bản demo và phục hồi](docs/HANDOVER.md) và [chính sách media](docs/MEDIA_LOCAL.md).

Chưa tích hợp TMDB. Cần xác minh riêng quyền phân phối hình ảnh, video, phụ đề và tài nguyên nhận diện trước khi chia sẻ. Giữ thông báo bản quyền OFL của Be Vietnam Pro. Chưa xác nhận vận hành công khai hoặc khả năng tương thích mọi thiết bị.

<a id="docs"></a>

## Tài liệu

| Chủ đề | Tài liệu liên quan |
| --- | --- |
| Sử dụng | [Người xem](docs/USER_GUIDE.md) · [Quản trị viên](docs/ADMIN_GUIDE.md) · [Xử lý video](docs/MEDIA_LOCAL.md) |
| Yêu cầu | [Đặc tả](MOVIEX_SPEC.md) · [SRS](docs/SRS.md) · [Phân quyền](docs/ROLE_PERMISSION_MATRIX.md) |
| Kỹ thuật | [API](docs/API_CONTRACT.md) · [Quyết định kiến trúc](docs/DECISIONS.md) · [ERD](docs/DB_ERD.puml) · [Từ điển dữ liệu](docs/DB_DICTIONARY.md) |
| Sơ đồ | [Kiến trúc](docs/ARCHITECTURE.puml) · [Ca sử dụng](docs/USE_CASES.puml) · [Lớp](docs/CLASSES.puml) · [Hoạt động](docs/ACTIVITY.puml) |
| Luồng xử lý | [Xác thực](docs/SEQUENCE_AUTH.puml) · [Xem phim](docs/SEQUENCE_WATCH.puml) · [Xuất bản](docs/SEQUENCE_PUBLISH.puml) |
| Tiến độ | [Lộ trình](docs/ROADMAP.md) |

<div align="center">

**MovieX · Beyond the screen**

[Trở về đầu trang](#moviex) · [Ảnh nhận diện MovieX](docs/assets/moviex-banner.png)

</div>
