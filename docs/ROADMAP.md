# Lộ trình local

Phân kỳ đề xuất theo SPEC. Chỉ bắt đầu bước kế khi nhánh trước đã merge vào main. Mỗi bước cập nhật README, contract, quyết định, trạng thái và chạy build, lint, typecheck, test cùng hồi quy các bước trước.

| Bước | Sản phẩm | Kiểm chứng bổ sung trước khi đóng |
|---|---|---|
| 01 | Workspaces, theme, health, OpenAPI, tài liệu | Cài sạch, smoke qua proxy, xử lý mất API |
| 02 | MySQL, Prisma, ERD, seed | DB test biệt lập, migration từ trống, seed hai lần, FK, unique, transaction |
| 03 | Auth, session, profile, mail outbox | Verify, reset, refresh reuse, revoke, quyền và CSRF |
| 04 | API danh mục công khai, quản trị nội dung và tìm kiếm cho giao diện sau này | Draft, soft delete, restore, filter, CRUD, lịch banner |
| 05 | Storage, FFmpeg, API phát và kiểm thử trình duyệt | Upload, job, Range, HLS có quyền, VTT, biến thể thật |
| 06 | Tiến độ, gợi ý, bookmark, điểm, bình luận, báo cáo và thông báo cá nhân | Tách tài khoản, chống ghi cũ, resume, quyền sở hữu và chống gửi lặp |
| 07 | Quản trị user, moderation, thông báo, dashboard, settings và audit | Race Admin cuối, retry lịch gửi, đối chiếu KPI với MySQL và bảo trì |
| 08 | Giao diện Guest/User và Player React | Playwright với MySQL test, MP4, HLS, 390/768/1440 px, bàn phím và hồi quy |
| 09 | Giao diện quản trị React | Guard, thống kê, quản lý nội dung và video, kiểm duyệt, lịch giao, cài đặt và audit với MySQL test |
| 10 | Kiểm thử và bàn giao local | [Truy vết](REQUIREMENTS_TRACEABILITY.md), [kết quả](TEST_REPORT.md), cài sạch, rà soát quyền, hồi quy và tài liệu |
