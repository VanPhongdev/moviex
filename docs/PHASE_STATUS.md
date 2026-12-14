# 01 · Phân tích và khởi tạo nền tảng

14/12/2026 · Nhánh `codex/phase-01-foundation` từ main 89a0823 · **PASS các tiêu chí kỹ thuật local**. Chờ review và merge trước bước 02.

| Yêu cầu | Kết quả | Lệnh và bằng chứng |
|---|---|---|
| Môi trường, repo và lockfile | PASS | git status -sb, git pull --ff-only origin main (đã đồng bộ), node -v 22.19.0, npm -v 10.9.3, git --version 2.48.1.windows.1. npm install và npm ci --no-fund thành công, lần cài sạch báo 0 lỗ hổng |
| Hai workspace strict | PASS | npm run lint, npm run typecheck, npm run build đều exit 0. Vite tạo bundle và Nest biên dịch ESM |
| API và tài liệu runtime | PASS | npm run dev khởi động cả hai app. Node fetch GET /api/v1/health trực tiếp trên 3000 và qua 5173 cùng trả 200 {"status":"ok"}. Mở /api/docs bằng trình duyệt thấy health và HealthDto. /media/test qua proxy trả JSON 404 đúng dự kiến |
| Web | PASS | Trình duyệt localhost:5173 hiển thị “Đã kết nối API” và bấm “Kiểm tra lại” thành công. Vitest kiểm tra loading, payload sai, nút thử lại và phục hồi bằng fixture chỉ trong test |
| Smoke và hồi quy | PASS | npm test đạt 5/5 Jest + Supertest (health, CORS, request ID, hai đường 404, OpenAPI, env) và 1/1 Vitest. Chưa có bước trước để hồi quy |
| Prisma scaffold | PASS | npm exec -- prisma validate --schema apps/api/prisma/schema.prisma hợp lệ, không mở kết nối DB |
| Tài liệu và Git | PASS | Đối chiếu README bằng Node với cả 7 script root. git check-ignore xác nhận .env hai app, node_modules, dist và storage. Chỉ đưa .env.example vào Git. Giữ nguyên AGENTS, SPEC và banner |

## Các lần chạy cần lưu ý

Build ban đầu FAIL do module Nest và import font. Đã sửa ESM và CSS. Test 404 ngoài prefix từng FAIL, đã bổ sung fallback. Vitest trong sandbox BLOCKED do spawn EPERM, chạy ngoài sandbox thành công. npm audit ban đầu báo 22 cảnh báo, đã cập nhật phụ thuộc gián tiếp và kiểm tra lại qua npm ci. npm còn cảnh báo deprecated ở whatwg-encoding gián tiếp từ jsdom và Node báo VM modules thử nghiệm cho Jest.

## Tệp và giới hạn

- Root package.json, package-lock.json, eslint.config.mjs, .gitignore và README. apps/api chứa bootstrap, config, common, health, schema và test HTTP. apps/web chứa theme, router, API client, kiểm tra kết nối và test.
- docs có API_CONTRACT, DECISIONS, SRS, ROLE_PERMISSION_MATRIX, ROADMAP và ARCHITECTURE.puml. Chưa render PlantUML, chưa chạy trên Linux/macOS hoặc kiểm thử đa thiết bị. Lỗi và retry kiểm tra bằng test component, chưa ngắt server trong trình duyệt.
- Máy có dịch vụ MySQL Running và client 8.4.7 ngoài PATH. Chưa xác thực server hay tài khoản. Chuẩn bị các DB local riêng và quyền theo README. Bước 02 mới cấu hình client, adapter, kiểm tra kết nối, migration, seed và test MySQL. Không thay đổi dữ liệu ở bước này.
- SMTP, FFmpeg, Playwright và chức năng nghiệp vụ thuộc bước sau. Khi tới bước tương ứng, xác minh gửi qua outbox hoặc SMTP test và kiểm tra ffmpeg -version, ffprobe -version trước khi tạo media hợp pháp.
