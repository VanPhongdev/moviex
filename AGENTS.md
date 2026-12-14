# MovieX — quy tắc làm việc cho Codex

- Đọc `MOVIEX_SPEC.md`, `docs/PHASE_STATUS.md`, `docs/API_CONTRACT.md`, `docs/DECISIONS.md` (nếu tồn tại) và source hiện tại trước khi sửa.
- Chỉ làm giai đoạn được yêu cầu; đọc code cũ trước, không tạo lại repo, không ghi đè thay đổi người dùng. Nếu thiếu tiền đề, báo blocker và sửa tối thiểu trong phạm vi có liên quan; không giả định đã hoàn thành bước trước.
- Không làm deployment: không Docker/Docker Compose, Nginx, cloud hosting, CI/CD, publish hoặc hướng dẫn dựng production server. Chỉ chạy local, bảo mật và tài liệu local.
- Stack bắt buộc React + TypeScript + NestJS + TypeScript + MySQL + Prisma; chọn bản ổn định tương thích và pin lockfile. Không chuyển sang Express thuần, Next.js, Spring Boot, SQLite, Firebase hay các BaaS thay MySQL.
- Tách feature modules và DTO; áp dụng validation, error handling, authorization ở backend. Không hardcode secrets, không ghi raw token/password, không cho API public truy cập phim nháp, media private, dữ liệu người dùng khác.
- Dùng API thật; chỉ dùng fake data trong seed và test fixtures. Không giả lập thành công, không báo đã chạy kiểm thử nếu chưa chạy. Không dùng localStorage cho token, bookmark, lịch sử hoặc dữ liệu nghiệp vụ.
- Không tải hoặc nhúng video không có quyền. Với media local, bảo vệ path, MIME/size, URL, quyền phát và xử lý lỗi. Không đưa thông tin bí mật, node_modules, upload hay .env vào Git.
- Mỗi giai đoạn có Definition of Done; chạy các script build/typecheck/test/lint phù hợp và kiểm thử hồi quy bước trước; ghi lệnh và kết quả PASS/FAIL/BLOCKED vào `docs/PHASE_STATUS.md`, cập nhật contract/migration/README và decisions. Chỉ tuyên bố PASS nếu các tiêu chí được kiểm chứng. Nếu chưa thể chạy MySQL/SMTP/FFmpeg, ghi rõ phần chưa kiểm thử và cách chạy lại.
- Không tự ý xóa database, chạy reset migration dữ liệu dev, hoặc thực hiện thao tác không thể phục hồi. Chỉ chạy clear/reset trên database test được xác định rõ, có bảo vệ DATABASE_URL.
- Giữ UI tiếng Việt, hình ảnh có quyền, responsive, dễ tiếp cận; không copy chính xác giao diện Netflix/Disney+. Không bỏ yêu cầu trong SPEC mà không báo người dùng.
- Kết thúc giai đoạn bằng báo cáo ngắn tiếng Việt: đã làm, tệp thay đổi, lệnh chạy, test và kết quả, blocker/giới hạn, những việc cần người dùng làm/thông tin cần chuẩn bị; dừng trước giai đoạn tiếp.
