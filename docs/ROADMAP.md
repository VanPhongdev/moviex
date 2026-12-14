# Lộ trình local

Phân kỳ đề xuất theo SPEC. Chỉ bắt đầu bước kế khi nhánh trước đã merge vào main. Mỗi bước cập nhật README, contract, quyết định, trạng thái và chạy build, lint, typecheck, test cùng hồi quy các bước trước.

| Bước | Sản phẩm | Kiểm chứng bổ sung trước khi đóng |
|---|---|---|
| 01 | Workspaces, theme, health, OpenAPI, tài liệu | Cài sạch, smoke qua proxy, xử lý mất API |
| 02 | MySQL, Prisma, ERD, seed | DB test biệt lập, migration từ trống, seed hai lần, FK, unique, transaction |
| 03 | Auth, session, profile, mail outbox | Verify, reset, refresh reuse, revoke, quyền và CSRF |
| 04 | API danh mục công khai, quản trị nội dung và tìm kiếm cho giao diện sau này | Draft, soft delete, restore, filter, CRUD, lịch banner |
| 05 | Storage, FFmpeg, API phát và kiểm thử trình duyệt | Upload, job, Range, HLS có quyền, VTT, biến thể thật |
| 06 | Progress, đề xuất, bookmark, rating, comment, report | Tách tài khoản, dedup, resume, ownership |
| 07 | Quản trị user, moderation, thông báo | Race Admin cuối, retry lịch gửi, audit |
| 08 | KPI, settings, hoàn thiện UX và tài liệu | Đối chiếu DB, Playwright, responsive, accessibility, hồi quy đầy đủ và sơ đồ PlantUML |
