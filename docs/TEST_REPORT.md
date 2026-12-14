# MovieX · kiểm thử bàn giao local 14/12/2026

Windows, PowerShell, Node 22.19.0, npm 10.9.3, Git 2.48.1.windows.1, MySQL 8.4.7, FFmpeg và ffprobe 9.1 essentials Gyan, Chrome 158.0.8127.108, Playwright Core 1.66.0. Theo lockfile dùng TypeScript 5.9.3, React 19.3.1, Vite 8.4.2, Tailwind 4.3.5, Nest 12.6.3, Prisma 7.10.1 và HLS.js 1.7.5.

## Cài đặt và hồi quy

Chạy từ root theo [README](../README.md) với môi trường test riêng. Số ca tính theo runner, mỗi kịch bản trình duyệt gồm nhiều bước. Không cộng lặp các lần chạy lại. [Ma trận](REQUIREMENTS_TRACEABILITY.md) chỉ đến từng nhóm test và phần đối chiếu mã.

| Lệnh | Kết quả thực tế |
|---|---|
| npm.cmd ci --no-audit --no-fund | PASS, added 811 packages, postinstall db:generate sinh Prisma Client 7.10.1 |
| npm.cmd audit | PASS, found 0 vulnerabilities tại thời điểm chạy, không có cảnh báo high cần nâng phiên bản theo kết quả này |
| npm.cmd run lint và npm.cmd run typecheck | PASS, ESLint và tsc --noEmit ở hai workspace |
| npm.cmd run build | PASS, Nest tsc và Vite. Cảnh báo chunk index 541,35 kB, HLS 578,80 kB trước gzip |
| npm.cmd test | PASS 32/32 gồm Jest 13, HTTP 7 và Vitest/Testing Library 12 |
| npm.cmd run test:db | PASS 28/28 trước khi thêm ca 501 người. Ba migration, No pending migrations to apply, Database schema is up to date!, No difference detected |
| npm.cmd run test:media | PASS 8/8 với FFmpeg thật, MP4, HLS, WebVTT, quyền, lỗi, job và chống trùng |
| npm.cmd run test:viewer | PASS 1/1 qua Chrome, Vite và Nest |
| npm.cmd run test:admin -w apps/api | PASS 1/1 sau khi build web |

Sau khi sửa banner, player và chia lô thông báo, chạy lại build, lint, typecheck và npm.cmd test -w apps/web (12/12). Từ apps/api chạy tsc rồi `node --test --test-concurrency=1 dist/test/activity.integration.js dist/test/console.integration.js dist/test/viewer.integration.js`. PASS 9/9 trong 197,13 giây, không bỏ qua ca nào. Gồm 7 ca activity với ca mới gửi cùng sự kiện hai lần cho 501 người và kiểm tra đúng 501 lượt giao, cùng hai hành trình trình duyệt có kiểm tra banner phía User. Tổng **71 ca riêng biệt đạt** qua các lượt, gồm 32 cơ bản, 29 DB, 8 media và 2 trình duyệt.

### Tái lập từ MySQL trống

Hai lượt dùng mysqld --no-defaults --initialize với thư mục tạm mới, chỉ loopback, cổng 53956 rồi 58654. Tạo moviex_test và tài khoản tạm chỉ có quyền schema test. Lượt sau thử cú pháp RANDOM PASSWORD và nhóm quyền trong README. Từ apps/api với TEST_DATABASE_URL riêng, dùng Prisma CLI của workspace và test đã biên dịch.

```sh
prisma migrate deploy --config prisma.test.config.ts
prisma migrate diff --config prisma.test.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code
node --test dist/test/mysql.integration.js
```

PASS cả hai lượt. Áp dụng 20261214000100_initial, 20261214000100_transcode_metadata và 20261214000200_activity. No difference detected. 4/4 gồm đối chiếu 31 bảng nghiệp vụ, 51 FK, ràng buộc, readiness và seed hai lần giữ nguyên số bản ghi, hash Admin, 12 phim gồm 4 bộ và 2 nháp. Đã dừng và dọn instance tạm. Bộ hồi quy dùng moviex_test cổng 3306 có guard. Không reset moviex_dev.

Thử Vite createServer trên 5173 và Nest createApp trên 3000 ở chế độ test. GET /, /admin, /api/v1/health, /api/v1/health/ready, /api/docs và /api/docs-json đều 200. OpenAPI có 121 đường dẫn kể cả probe test. Tiến trình Nest thứ hai khi cổng bận thoát mã 1 trước giới hạn 25 giây sau khi sửa main.ts. Đóng cả hai server sau phép thử.

### Lỗi trong quá trình kiểm tra

- FFmpeg bị EPERM khi gọi trong sandbox. Đã chạy được trực tiếp tại máy và kiểm thử chuyển mã thật.
- Lượt chuẩn bị DB đầu tiên không tìm thấy build/types.js vì resolve sai entry Prisma. Chuyển sang CLI build/index.js rồi chạy lại trên thư mục mới.
- TS7022/TS7023 ở bài kiểm tra metadata mới chặn typecheck và biên dịch test Admin. Bổ sung kiểu trả về, chạy lại thành công.
- Cue VTT chỉ có số thứ tự gây lỗi xử lý, nay trả 400. Segment không tồn tại với ticket hợp lệ trả 404, không lộ đường dẫn. Đã bổ sung assertion trong media.integration.ts.
- Trang chủ từng bỏ qua banner phim ngoài featured. Đã ưu tiên lịch banner. Đổi nguồn sau khi tự chuyển tập có thể phát lại dù đã dừng. Đã tách cờ tự phát lần đầu. Kiểm tra mã cho trường hợp tự chuyển tập, không suy rộng thành kiểm thử mọi nút.

## Rà soát bảo mật và toàn vẹn

- HTTP duyệt metadata của 161 handler Nest trong test, 90 thuộc Admin kể cả probe. So khớp public, ADMIN và kiểm tra Origin. Đây là kiểm tra khai báo, không phải 161 lần thử request độc lập. Supertest và Playwright kiểm tra Guest, User, Admin, quyền sở hữu, tài khoản khóa, phiên hết hiệu lực, đổi quyền, tranh chấp Admin cuối, bảo trì và khôi phục.
- AccessGuard mặc định yêu cầu phiên hợp lệ, kiểm tra HS256, issuer, audience, hạn 600 giây và trạng thái hiện tại. Refresh ngẫu nhiên 32 byte, lưu HMAC, xoay và thu hồi khi replay. Cookie HttpOnly SameSite Strict, Secure tắt cho HTTP local. CORS theo danh sách và kiểm tra Origin ở đường dùng cookie. Token xác minh 60 phút, reset 15 phút, một lần. bcrypt cost 12, giới hạn 72 byte. Throttle theo tuyến auth và tương tác, không có hạn mức IP chung cho toàn ứng dụng.
- ValidationPipe loại yêu cầu thừa trường. Đối chiếu DTO, select, audit, logger theo request ID và lỗi công khai. Kiểm tra Git theo tên tệp, mẫu khóa riêng, JWT và token thông dụng. Chỉ mẫu env được theo dõi. Không thấy raw SQL Unsafe, dangerouslySetInnerHTML hoặc truy cập localStorage trong mã app. Kiểm tra mẫu không chứng minh tuyệt đối không có bí mật.
- Multipart một tệp, không nhận field tùy ý, giới hạn theo loại 1/2/8/100/1024 MiB. Kiểm tra chữ ký, MIME, thư mục, liên kết khi hệ điều hành cho phép. Không nhận nguồn tải URL tùy ý. Spawn không shell, giới hạn giao thức file, timeout và stdout probe 64 KiB. Truyền stream, thử HEAD, 206 và 416. Ticket băm trong RAM giới hạn 5.000, TTL 900 giây. Kiểm tra từng playlist, segment và nguồn theo phiên và quyền, gồm nội dung riêng và đã gỡ.
- Migration và DB kiểm tra FK, unique, CHECK, giao dịch. Dùng tham số Prisma.sql, EXISTS và khóa phụ ID cho sắp xếp. Danh sách công khai giới hạn 100, đếm và lấy ID rồi đọc theo lô, tránh truy vấn riêng từng phim. Lượt xem sau min(30 giây, nửa thời lượng) theo bucket 30 phút. Tiến độ theo tập có revision, hoàn tất 90%. Job có lease, cập nhật có điều kiện. Giao thông báo dùng khóa duy nhất và giao dịch. Dừng worker, timer và pool qua lifecycle Nest.
- Giới hạn còn lại gồm LOCATE và tổng hợp trên tập lớn, danh sách lựa chọn Admin ghép nhiều trang, chi tiết tải các mùa, giao dịch giao tin phụ thuộc tổng người nhận. Chưa đo tải lớn hay bộ nhớ dài hạn.

## Giao diện, phạm vi và giới hạn

Viewer dùng DevOutbox trên đĩa trong thư mục test riêng, kiểm tra nội dung mã hóa, xác minh và đặt lại mật khẩu. Dùng clip testsrc 36 giây, theo dõi cue, PUT tự lưu sau 15 giây, dừng và đăng nhập trong context mới. Kiểm tra MP4, HLS.js, lọc, chi tiết, 404 và tương tác. Console kiểm tra tạo nội dung, chuyển mã, xuất bản, kiểm duyệt, giao thông báo theo lịch, thống kê, audit và cấu hình. Xem ảnh trang chủ và Admin ở 390, 768 và 1440 px, không thấy cắt nội dung chính. Thanh điều hướng thu gọn, bảng có vùng cuộn riêng. Đối chiếu bàn phím, focus, dialog, giảm chuyển động, loading, trống và lỗi qua mã, test thành phần và trình duyệt. Chưa kiểm tra từng điều khiển bằng trình đọc màn hình hoặc chứng nhận WCAG.

**BLOCKED S5.6** cần mở cùng nguồn HLS trên Safari có native HLS và thử bật, thoát PiP trong trình duyệt tương tác hỗ trợ. Xác nhận hình, tiếng, tua và trở về đúng vị trí. Không ngoại suy từ Chrome headless. SMTP ngoài không áp dụng, không gửi email thật. Chưa chạy trên Linux/macOS. Sơ đồ bàn giao dạng nguồn PlantUML, máy thiếu công cụ render. Cảnh báo phụ thuộc gián tiếp whatwg-encoding và Jest VM Modules experimental không chặn test.
