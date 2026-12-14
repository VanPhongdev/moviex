# Đối chiếu MOVIEX_SPEC.md với bản local

Mã Sx.y bám mục x của [SPEC](../MOVIEX_SPEC.md). PASS biểu thị bằng chứng trong phạm vi cột kiểm tra, bao gồm đối chiếu mã khi ghi rõ. BLOCKED là phần chưa thể xác nhận trong môi trường này. NOT_APPLICABLE là tùy chọn hoặc ngoài phạm vi. Xem [báo cáo](TEST_REPORT.md) để phân biệt kiểm tra tĩnh, API và trình duyệt.

Các ký hiệu DB, Auth, Cat, Media, Act, Admin, Viewer, Console lần lượt là các tệp mysql, auth, catalog, media, activity, admin, viewer, console có hậu tố .integration.ts trong [apps/api/test](../apps/api/test). HTTP là http.smoke.ts. Web là Vitest trong [apps/web/src](../apps/web/src). Đường dẫn API mặc định dưới /api/v1, trừ /media và /api/docs. Đối chiếu trường, kiểu, nullable, khóa và index trong [từ điển](DB_DICTIONARY.md), request và response trong [contract](API_CONTRACT.md).

| ID | Yêu cầu và vị trí | Bằng chứng và lý do | Kết quả |
|---|---|---|---|
| S1.1 | Local, Node LTS, npm workspaces, strict TS, cấu trúc apps/web và apps/api | package.json, hai tsconfig, lockfile, ci, build, typecheck. Giao diện dùng chung main.tsx, tách features, admin và services | PASS |
| S1.2 | React/Vite, Tailwind, Motion, Router, Query, Zustand, fetch, Zod/RHF, Lucide, HLS.js, Recharts | Kiểm tra import, build, Web, Viewer và Console | PASS |
| S1.3 | NestJS, Prisma/MySQL, validator, transformer, Config, Swagger, Passport JWT, bcrypt, throttler, lịch gửi, outbox, storage và FFmpeg | app.ts, auth.module.ts, admin/notifications.ts, DB, Auth, Media, Admin | PASS |
| S1.4 | Cổng 5173/3000, proxy, ID chuỗi, UTC, trang giới hạn, lỗi, OpenAPI | vite.config.ts, common/http.ts, catalog.dto.ts, HTTP, Cat và Viewer qua Vite cổng test. Form có validation riêng, lỗi API dùng message chung | PASS |
| S1.5 | Nội dung có quyền, nhận diện riêng | Tài sản gốc, poster minh họa, seed hư cấu và scripts/pattern.ts tạo video bằng lavfi. Không có video Git | PASS |
| S1.6 | Redis, cloud, thanh toán, thuê bao, DRM thương mại, triển khai | Tùy chọn hoặc loại khỏi phạm vi local | NOT_APPLICABLE |
| S2.1 | Guest, User xác minh, ADMIN, trạng thái và sở hữu | auth/policy.ts, guard toàn cục, HTTP, Auth, Admin, Act, Console. Public media có kiểm tra ticket riêng | PASS |
| S2.2 | /auth/register, verify-email, resend-verification, login, forgot-password, reset-password, change-password | Auth kiểm tra race, byte, cooldown, expiry, dùng lại, phản hồi chung và thu hồi. Viewer mở thư mã hóa thật | PASS |
| S2.3 | /auth/bootstrap, refresh, logout, logout-all và /users/me/sessions | Auth kiểm tra Origin, thuật toán, sai claim, replay, hai refresh đồng thời, khóa và quyền phiên. Web kiểm tra cache, Viewer đăng nhập lại | PASS |
| S2.4 | /users/me, avatar, preferences, Admin bootstrap | Auth, Media và DB kiểm tra hồ sơ, upload theo chủ, mật khẩu seed giữ nguyên. Không tạo role qua form đăng ký | PASS |
| S2.5 | SMTP bên ngoài | Không có adapter SMTP được cấu hình. Dùng DevOutbox trên ổ đĩa. Không có email thật | NOT_APPLICABLE |
| S3.1 | User.role enum, RefreshSession, EmailVerificationToken, PasswordResetToken, NotificationPreference | Prisma, DB, Auth. Hai vai trò cố định, hash và expiry, lịch sử thu hồi | PASS |
| S3.2 | Movie, Genre, Country, MovieGenre, MovieCountry, Person, Credit, Banner | Cat, Console. Slug ổn định, ngày/năm, độ tuổi, featured, metadata, lịch và tham chiếu. IMDb chỉ khi có nguồn | PASS |
| S3.3 | Season, Episode, MediaAsset, VideoSource, Subtitle, TranscodeJob | DB, Cat, Media. Mùa và tập 0 cho MOVIE, số dương cho TV_SERIES, khóa cha và số không nullable, trạng thái và tệp ngoài MySQL | PASS |
| S3.4 | Bookmark, WatchHistory, Rating, Comment, CommentReport, MovieReport | DB, Act. Khóa chủ và đối tượng, CHECK 1–10, cùng phim, revision, soft delete, chống trùng báo cáo | PASS |
| S3.5 | Notification, UserNotification, MovieViewEvent, AuditLog, SystemSetting, IdempotencyRequest | Schema, DB, Act, Admin, Media. Khóa giao và bucket, JSON đã lọc. Bảng IdempotencyRequest dự phòng, các luồng thực có khóa nghiệp vụ riêng | PASS |
| S3.6 | Migration, seed, FK, unique, index, giao dịch, chính sách xóa | DB trên MySQL trống và test sẵn có, ERD đối chiếu information_schema, seed hai lần, 12 phim gồm 4 bộ và 2 nháp. Cat có EXPLAIN | PASS |
| S4.1 | /movies, search, suggestions, featured, latest, trending, related, /genres, /countries, /people | Cat và Viewer. ranking.ts lọc tên Việt/gốc, credit, thể loại, nước, năm, loại, trạng thái, chất lượng. EXISTS, sort và khóa phụ ổn định | PASS |
| S4.2 | /movies/:slug, mùa, tập, trailer, /banners/active, đánh giá và gợi ý | Cat, Act, Media, Viewer. Chỉ lấy public, metadata tách playable, không trả đường dẫn đĩa. Gợi ý theo thể loại và trending | PASS |
| S4.3 | /admin/movies/:id/preview, quan hệ, trạng thái và tài nguyên | Cat, Console. CRUD, sắp tập, kiểm tra FK, xóa mềm, khôi phục, banner tắt khi gỡ phim. Tệp chưa gắn có thể dọn qua kho | PASS |
| S5.1 | LocalStorage phía Nest, kiểm tra tên, size, MIME, chữ ký, VTT và dung lượng | Media kiểm tra đường dẫn, symlink theo hỗ trợ hệ điều hành, tệp sai và phụ đề thiếu thời gian. assets.ts và storage.ts không nhận URL ngoài | PASS |
| S5.2 | FFprobe, FFmpeg, hàng đợi bền, tranh chấp, recovery, retry, cancel, cleanup | Media và Console. spawn không shell, timeout, checksum, một worker mỗi tiến trình, lease và cập nhật có điều kiện | PASS |
| S5.3 | /episodes/:id/playback và /media/playback/:id/:file, Range, HEAD, 206/416, MP4, HLS và track | Media kiểm tra cookie, quyền từng file, playlist, ≥2 variant, segment thiếu, khóa và thu hồi. Viewer giải mã MP4/HLS và đọc cue VTT | PASS |
| S5.4 | Player, tốc độ, âm thanh, tua, fullscreen, PiP, rạp, phím tắt, tập trước/sau, Auto, report và retry | Đọc player.tsx, Viewer phát, dừng, đổi chất lượng và tiếp tục. Console xem trước tập bộ. Chưa thao tác từng nút trên mọi trình duyệt | PASS |
| S5.5 | Tự lưu, xung đột, tiếp tục và lượt xem | Viewer kiểm tra PUT tự động, pause, phiên khác và reload. Media, Act kiểm tra tập TV, stale, 90%, dedup và xóa lịch sử | PASS |
| S5.6 | Native HLS Safari và PiP trên thiết bị hỗ trợ | Máy Windows Chrome headless. Cần Safari và thiết bị có cửa sổ PiP để xác minh trực tiếp | BLOCKED |
| S5.7 | Khóa giải mã HLS | Pipeline hiện không sinh khóa mã hóa, ticket bảo vệ file phát | NOT_APPLICABLE |
| S6.1 | /users/me/bookmarks, history, continue-watching, recommendations, stats | Act, Viewer, Media. Tìm/lọc/sắp, thêm trùng, xóa một/tất cả, riêng tư, tiến độ nhiều phiên | PASS |
| S6.2 | /movies/:movieId/rating, ratings, comments, /comments/:id và /reports | Act, Admin, Viewer, Console. Điểm tổng hợp DB, CRUD own, reply, ẩn dây chuyền, text thuần, phân trang, giới hạn, trạng thái và ghi chú riêng | PASS |
| S6.3 | /users/me/notifications và preferences | Act, Admin, Viewer, Console. Sự kiện bookmark và reply, lịch, opt-out, retry, count, đọc một/tất cả, xóa theo chủ | PASS |
| S6.4 | Cách ly cache và quyền riêng tư | Web, Auth, Act, services/session.ts. Xóa cache khi đổi phiên, không dùng localStorage, projection bình luận không email | PASS |
| S7.1 | /admin, /admin/dashboard, /admin/audit-logs | Admin kiểm tra KPI theo UTC, bucket, top, genre, audit. Web kiểm tra ngày/tuần/tháng. Console đọc KPI và lọc tác nhân | PASS |
| S7.2 | /admin/movies, /admin/movies/:id, /admin/seasons, /admin/episodes, /admin/media, /admin/genres, /admin/countries, /admin/people, /admin/banners | Cat, Media, Console. CRUD, preview ảnh/video, vai diễn, upload, công khai và hiển thị bên User | PASS |
| S7.3 | /admin/users, /admin/comments, /admin/ratings, /admin/reports | Admin và Console. Chặn Admin cuối đồng thời, quyền phiên, kiểm duyệt, lý do, người xử lý và audit | PASS |
| S7.4 | /admin/notifications, /admin/settings, /settings/public | Admin, Console. Lịch, hủy, phát lại, delivery, typed settings, bảo trì và phục hồi | PASS |
| S8.1 | /, /movies, /series, /browse, /search, /movie/:slug, /watch/:episodeId | main.tsx, catalog.tsx, detail.tsx, theme.css, Web và Viewer. Hero, giảm chuyển động, carousel, navbar, hàng phim theo API, poster fallback, URL bộ lọc | PASS |
| S8.2 | /login, /register, /verify-email, /resend-verification, /forgot-password, /reset-password, /profile, /my-list, /history, /notifications, /terms, /privacy, 404 | main.tsx và account.tsx, Web, Viewer. Kiểm tra định tuyến và form, lỗi, loading, trạng thái trống và redirect. Chính sách đọc cấu hình | PASS |
| S8.3 | Sidebar, bảng, modal, toast, focus, xác nhận, tải thật, breakpoint | Layout.tsx, common.tsx, ui.tsx và admin.css. Console và Viewer đo chiều rộng, phím, ảnh 390/768/1440. Không phải chứng nhận WCAG | PASS |
| S9.1 | Phòng vệ, giới hạn, log, dữ liệu, hiệu năng và shutdown | HTTP, Auth, DB, Act, Media, Admin và [rà soát](TEST_REPORT.md). Kiểm tra mã và đường đi quan trọng, chưa đo tải lớn | PASS |
| S9.2 | Jest, Supertest, MySQL, Vitest, Testing Library và Playwright | [Lệnh và số lượng](TEST_REPORT.md), kiểm thử local dùng dữ liệu tách biệt | PASS |
| S9.3 | README, hướng dẫn, SRS, ma trận quyền, API, quyết định, PlantUML, từ điển, truy vết | Liên kết trong README và bản nguồn docs. ERD đối chiếu DB. Không yêu cầu ảnh render để đọc mã sơ đồ | PASS |
