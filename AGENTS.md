# MovieX — quy tắc làm việc cho Codex

- Đọc `MOVIEX_SPEC.md`, `reports/PHASE_STATUS.md`, `docs/API_CONTRACT.md`, `docs/DECISIONS.md` (nếu tồn tại) và source hiện tại trước khi sửa.
- Chỉ làm giai đoạn được yêu cầu; đọc code cũ trước, không tạo lại repo, không ghi đè thay đổi người dùng. Nếu thiếu tiền đề, báo blocker và sửa tối thiểu trong phạm vi có liên quan; không giả định đã hoàn thành bước trước.
- Không làm deployment: không Docker/Docker Compose, Nginx, cloud hosting, CI/CD, publish hoặc hướng dẫn dựng production server. Chỉ chạy local, bảo mật và tài liệu local.
- Stack bắt buộc React + TypeScript + NestJS + TypeScript + MySQL + Prisma; chọn bản ổn định tương thích và pin lockfile. Không chuyển sang Express thuần, Next.js, Spring Boot, SQLite, Firebase hay các BaaS thay MySQL.
- Tách feature modules và DTO; áp dụng validation, error handling, authorization ở backend. Không hardcode secrets, không ghi raw token/password, không cho API public truy cập phim nháp, media private, dữ liệu người dùng khác.
- Dùng API thật; chỉ dùng fake data trong seed và test fixtures. Không giả lập thành công, không báo đã chạy kiểm thử nếu chưa chạy. Không dùng localStorage cho token, bookmark, lịch sử hoặc dữ liệu nghiệp vụ.
- Không tải hoặc nhúng video không có quyền. Với media local, bảo vệ path, MIME/size, URL, quyền phát và xử lý lỗi. Không đưa thông tin bí mật, node_modules, upload hay .env vào Git.
- Mỗi giai đoạn có Definition of Done; chạy các script build/typecheck/test/lint phù hợp và kiểm thử hồi quy bước trước; ghi lệnh và kết quả PASS/FAIL/BLOCKED vào `reports/PHASE_STATUS.md`, cập nhật contract/migration/README và decisions. Chỉ tuyên bố PASS nếu các tiêu chí được kiểm chứng. Nếu chưa thể chạy MySQL/SMTP/FFmpeg, ghi rõ phần chưa kiểm thử và cách chạy lại.
- Không tự ý xóa database, chạy reset migration dữ liệu dev, hoặc thực hiện thao tác không thể phục hồi. Chỉ chạy clear/reset trên database test được xác định rõ, có bảo vệ DATABASE_URL.
- Giữ UI tiếng Việt, hình ảnh có quyền, responsive, dễ tiếp cận; không copy chính xác giao diện Netflix/Disney+. Không bỏ yêu cầu trong SPEC mà không báo người dùng.
- Kết thúc giai đoạn bằng báo cáo ngắn tiếng Việt: đã làm, tệp thay đổi, lệnh chạy, test và kết quả, blocker/giới hạn, những việc cần người dùng làm/thông tin cần chuẩn bị; dừng trước giai đoạn tiếp.

## Git Workflow

### Branch Naming

- Không viết hoặc chỉnh sửa mã nguồn trực tiếp trên nhánh main.
- Kiểm tra trạng thái repository trước khi bắt đầu công việc.
- Tạo nhánh mới từ phiên bản main mới nhất.
- Đặt tên nhánh ngắn gọn, sử dụng chữ thường và dấu gạch ngang.
- Tên nhánh phải phản ánh chức năng hoặc nội dung đang thực hiện.
- Sử dụng tiền tố feature/, fix/, refactor/, docs/ hoặc chore/.
- Không sử dụng tiền tố codex/, ai/, agent/, phase/ hoặc đánh số giai đoạn trong tên nhánh.
- Không xóa hoặc ghi đè những thay đổi chưa commit của người dùng.

### Commit Convention

- Sử dụng Conventional Commits.
- Nội dung commit viết bằng tiếng Anh, ngắn gọn, tự nhiên và phản ánh đúng thay đổi thực tế.
- Chia commit theo từng nhóm chức năng hợp lý.
- Không sử dụng nội dung chung chung như "update code", "done" hoặc "complete task".
- Không đưa tên công cụ AI, tên prompt hoặc số thứ tự giai đoạn vào commit message.
- Không thay đổi thông tin tác giả đã được cấu hình trong Git.

### Development Workflow

- Đọc và hiểu mã nguồn hiện tại trước khi thực hiện thay đổi.
- Tuân thủ cấu trúc và quy ước của dự án.
- Chỉ thay đổi những nội dung liên quan đến yêu cầu.
- Viết mã nguồn rõ ràng, dễ đọc và dễ bảo trì.
- Không thêm comment giải thích những đoạn code hiển nhiên.
- Không sử dụng dữ liệu giả để che giấu chức năng chưa hoàn thành.
- Thực hiện đầy đủ build, lint, typecheck và testing phù hợp.
- Cập nhật README và tài liệu dựa trên những chức năng đã thực sự hoàn thành.
- Không commit file .env, mật khẩu, token hoặc node_modules.

### Completion

- Sau khi hoàn thành công việc, kiểm tra toàn bộ thay đổi.
- Commit mã nguồn vào nhánh đang phát triển.
- Push nhánh hiện tại lên remote nếu đã được cấu hình và có quyền truy cập.
- Không tạo Pull Request.
- Không tự merge vào main.
- Không force push hoặc tự ý xóa nhánh.
- Dừng lại sau khi hoàn thành và báo cáo kết quả để chủ repository kiểm tra và merge thủ công.

### Completion Report

Báo cáo kết quả bằng tiếng Việt, ngắn gọn và tập trung vào:

- Tên nhánh.
- Những thay đổi đã thực hiện.
- Kết quả kiểm thử.
- Các commit đã tạo.
- Trạng thái push.
- Những vấn đề còn tồn tại.
- Công việc cần thực hiện tiếp theo.

Không sử dụng văn phong quảng cáo, lời tự khen, nội dung dài dòng hoặc khẳng định chức năng đã hoạt động khi chưa kiểm thử.

  ## Quản lý tài nguyên hình ảnh

- Giữ nguyên ảnh gốc tại docs/assets/moviex-banner.png.
- Không tự ý xóa hoặc thay thế hình ảnh đã có.
- Tái sử dụng tài nguyên hình ảnh có sẵn trong dự án
  khi phù hợp với giao diện.