# MovieX — Đặc tả chung (Source of Truth)

## 1. Mục tiêu, phạm vi và nguyên tắc
Xây dựng nền tảng web xem phim Full-stack có thể chạy local, sử dụng React + NestJS + MySQL. Tên MovieX, slogan Beyond the screen. Thiết kế lấy cảm hứng từ trải nghiệm cinematic cao cấp, nhận diện riêng, không sao chép Netflix/Disney+. Hai khu vực Guest/User và Admin trong một React app. Không deployment, Docker, Nginx, CI/CD hoặc yêu cầu dịch vụ cloud. SQLite không thay MySQL. Không xử lý thanh toán, gói thuê bao, DRM thương mại (ngoài phạm vi). Nội dung sử dụng phải có quyền; seed phim hư cấu + ảnh/clip mẫu hợp pháp. Phần tích hợp bên ngoài phải có adapter local, không giả vờ hoạt động.

### Stack
- Node.js LTS phù hợp các thư viện; npm workspaces; TypeScript strict.
- Frontend React + Vite, Tailwind CSS, Framer Motion, React Router, TanStack Query, Zustand (UI/auth state in-memory), Axios hoặc fetch typed client, Zod + React Hook Form, Lucide React, HLS.js, Recharts.
- Backend NestJS, Prisma ORM + MySQL 8.x, class-validator/class-transformer DTO, @nestjs/config, @nestjs/swagger, Passport/JWT, bcrypt, throttler, scheduler, local storage adapter, email adapter SMTP/Dev Outbox, Jest + Supertest. FFmpeg/FFprobe cho video. Redis tùy chọn không làm blocker, không cần trong local.
- Test frontend: Vitest, Testing Library; E2E Playwright. Test tích hợp MySQL thật trong schema/database test riêng, không test với SQLite. Khóa phiên bản thực tế tương thích trong package-lock.json. Không dùng thư viện deprecated nếu có thay thế ổn định.

### Cấu trúc kỳ vọng
```
MovieX/
  AGENTS.md
  MOVIEX_SPEC.md
  package.json (workspaces, dev/build/lint/test)
  package-lock.json
  apps/
    web/ (React, Vite)
      src/{components,layouts,pages,features,hooks,services,stores,types,utils,routes}
    api/ (NestJS)
      src/{common,config,modules}
      prisma/{schema.prisma,migrations,seed.ts}
      test/
  reports/{PHASE_STATUS.md,TEST_REPORT.md,REQUIREMENTS_TRACEABILITY.md} (chỉ lưu local)
  docs/{API_CONTRACT.md,DECISIONS.md,DB_ERD.puml,...}
  assets/ (media seed nhỏ được phép lưu vào Git)
  storage/ (local upload/processing/dev-mail, gitignored)
  .env.example
  .gitignore
  README.md
```
Tên thư mục con trong app có thể khác nếu giải thích trong DECISIONS, không thay stack. API base /api/v1; local ports web 5173, Nest 3000 mặc định; dev proxy Vite cho /api, /media (và route cần thiết), không phụ thuộc CORS wildcard. Frontend không truy cập database. Tất cả ID serialize dạng thống nhất: khuyến nghị string hoặc integer chuẩn, không để BigInt JSON lỗi. Mốc ngày UTC ISO 8601 trong API, timezone hiển thị Việt Nam; pagination page/limit có max, stable sorting. Response chuẩn hóa, lỗi {code,message,details?}; frontend hiển thị field errors. Dùng OpenAPI làm nguồn contract runtime, đồng bộ docs/API_CONTRACT.md. Không để contract hai nơi lệch nhau.

## 2. Quyền và tài khoản
Guest: trang chủ, browse phim đã publish, filter/search, chi tiết, trailer, đăng ký, login. Phát nội dung chính yêu cầu User/Admin đã đăng nhập và email xác minh (seed đã verified); trailer công khai hợp lệ.
User: xem phim và tập, hồ sơ/avatar, đổi mật khẩu, quản lý phiên (revoke một/tất cả), bookmark (một danh sách yêu thích), lịch sử/progress, rating 1–10, comment + reply/edit/delete của mình, report comment/phim, notification đọc/xóa riêng, đề xuất. Một người dùng có thể đăng ký và không bao giờ tự cấp Admin.
Admin: quyền của User + quản trị tại /admin, CRUD nội dung, publish/unpublish, soft delete/restore, catalog người/thể loại/quốc gia, mùa/tập/media/phụ đề, banner, user role/lock, moderation, ratings, reports, notifications, settings, dashboard, audit. Guard backend + ownership + trạng thái; chặn vô hiệu hóa Admin đang hoạt động cuối cùng (kể cả request đồng thời); không hiển thị hash hay secret, không lộ dữ liệu không cần thiết.
Authentication: đăng ký, verify email, login, refresh rotation, logout, logout all, forgot/reset với token một lần hết hạn và lưu hash, đổi password revoke session; mật khẩu hash bcrypt phù hợp độ dài/byte, phản hồi không dò email; rate limit auth và tương tác; bị khóa thì token không dùng được. Access JWT ngắn hạn giữ in-memory; refresh token entropy cao (opaque hoặc JWT với rotation/DB hash) trong cookie HttpOnly, SameSite, Secure theo môi trường (local HTTP không giả bảo mật); kiểm tra Origin/CSRF phù hợp cookie. Không trả refresh token trong JSON, kiểm tra session/revocation theo chính sách. Dev mail outbox ở storage gitignored chỉ đọc bằng filesystem local, không có endpoint public trả token, không log secret. SMTP optional. Seed Admin thông qua biến môi trường riêng hoặc script setup có nhập password, không có default production password.

## 3. Domain dữ liệu và integrity
Đề xuất model Prisma (tên bảng có thể mapping snake_case):
- User, Role, UserRole (hoặc enum role nếu only USER/ADMIN và giải thích), RefreshSession, EmailVerificationToken, PasswordResetToken, NotificationPreference.
- Movie (slug unique, title, originalTitle, synopsis, posterAsset/backdropAsset hoặc URL hợp lệ, trailer URL/asset, kind MOVIE/TV_SERIES, releaseYear/date, durationSeconds, language, ageRating, quality, status phát hành UPCOMING/ONGOING/COMPLETED, publishState DRAFT/PUBLISHED, featured, publishedAt, soft-delete, metadata IMDb nếu có nguồn hợp lệ). MOVIE có một playable Episode đặc biệt/feature; TV_SERIES có Season và Episode. Không dùng nullable composite unique sai với NULL trong MySQL: mô hình hóa khóa duy nhất rõ ràng cho cả hai kind; enforce service invariant; transaction. Movie slug stable hoặc redirect nếu thay slug.
- Genre, Country, MovieGenre, MovieCountry; Person (bio, nationality, birthDate, image); Cast/crew (movieId, personId, role/character/credit).
- Season (movieId + number unique), Episode (movieId/seasonId + number unique theo mô hình không NULL bất định, synopsis, duration, thumbnail, date, publish state), MediaAsset, VideoSource, Subtitle, TranscodeJob. Nguồn MP4 hoặc master M3U8, variant thực có, trạng thái PENDING/PROCESSING/READY/FAILED. Không lưu binary vào MySQL.
- Bookmark (userId+movieId unique), WatchHistory (userId+episodeId unique, movieId nếu có và consistency, seconds, percent, completed, lastWatchedAt, duration snapshot; film lẻ là episode feature), Rating (userId+movieId unique, 1..10), Comment (parentId nullable, cùng movie; soft hide/delete), CommentReport, MovieReport (type/status, admin note).
- Banner với movieId, asset, title/description, position, activeFrom/to, enabled.
- Notification, UserNotification (delivery/read/deleted, unique target), schedule state, optional preference.
- MovieViewEvent (dedup rule session/episode/time; không coi refresh là view), AuditLog (actor/action/target/time/metadata đã lọc; không ghi secrets), SystemSetting (typed allowlist).
- PK, FK, NOT NULL, unique, index cho catalog/filter, timestamp, user activity, statistics, reports, publish status. Quyết định cascade/restrict/soft delete; không xóa mất dữ liệu người dùng ngoài ý muốn. Dùng Prisma transaction cho quy trình nhiều bước và locking/serializable + retry khi cần race invariants. Dùng migration version kiểm tra từ database trống, seed idempotent. Seed phim hư cấu 12–20 bản ghi gồm cả MOVIE/TV, nhiều thể loại, country, people, banners, season/episodes, draft/published; không seed lượt xem/rating giả dưới dạng thật trừ test/seed được đánh dấu.

## 4. Nghiệp vụ catalog
Public: list phim published + chưa xóa, search tên Việt/tên gốc/diễn viên/đạo diễn, filter genre/country/year/kind/releaseStatus/quality, sort latest/popular/rating, pagination/empty; search suggest debounced. Featured/banner theo thời gian; trending/top10 theo view hợp lệ, rating thật; related theo genre; user recommendations dựa trên lịch sử/thể loại, cold-start trending; không gắn nhãn AI khi chỉ dùng heuristic. Chi tiết gồm cast/crew/genres/countries, metadata, trailer, average/count, seasons + published episodes. Các nguồn phát hoặc tài nguyên vật lý không rò từ public API.
Admin: CRUD catalog + preview draft, quản lý slug/trạng thái, upload poster/backdrop, banner (order/time/active), quản lý mùa/tập và publish có điều kiện media READY; soft delete + restore, entity referenced thì reject/xác nhận phù hợp. Không orphan file và liên kết; kiểm tra FK và ownership.

## 5. Streaming và storage local
Dùng storage directory ngoài web public root, phân vùng assets public (chỉ artwork/trailer được phép) và video private. Tên file random, normalized path chống traversal; MIME + magic bytes nếu phù hợp, dung lượng và loại file allowlist, validate VTT, không cho URL tùy ý server fetch (SSRF); ffmpeg spawn argument array không shell, ffprobe xác định duration; validate upload, job bền vững MySQL, concurrency giới hạn, cleanup/cancel hợp lý; timeout và kiểm soát dung lượng, tránh duplicate hay unauthorized job. FFmpeg tự tạo clip mẫu hợp pháp từ testsrc hoặc media tự có. MP4 hỗ trợ Range 206, HEAD/Content-Length/Type/Accept-Ranges/416; HLS.js và native HLS khi hỗ trợ; quality chỉ lựa chọn variant thực của source, auto ABR, không quảng cáo 4K nếu không có. HLS playlist + segment + key (nếu có) đều phải auth, dùng cùng origin + cookie signed playback session/ticket ngắn hạn không leak URL/private path; đảm bảo refresh phiên trong khi xem và kiểm tra lock/revoke. Standard WebVTT có thể tải có kiểm soát. Có một nguồn sample MP4 và chuyển mã HLS ít nhất 2 chất lượng phù hợp nguồn nếu FFmpeg có; không copy/tải phim vi phạm bản quyền.

Player: Play/Pause, sound, seek, ±10s, progress/time, speed, fullscreen, PiP khi browser hỗ trợ, chất lượng/Auto thực, subtitles, prev/next cho series, autoplay next sau opt-in / browser allows, theatre mode, shortcuts không bắt phím khi input, thông báo lỗi/retry, report lỗi. Resume từ backend; autosave theo chu kỳ (~10–20s), pause/seek/end/route leave; không ghi mỗi giây, không làm mất progress do response cũ, hoàn thành theo ngưỡng có tài liệu. Watch event dedup không tăng chỉ vì reload. Giới hạn profile/local storage để tránh rò cross-account.

## 6. Tương tác người dùng
Bookmark CRUD idempotent + filter/search/sort; xóa một/tất cả lịch sử; resume per episode, continue watching, progress và recent. Rating 1–10 mỗi user/movie, update/delete, tính average và count không tin client. Comment create/reply (parent cùng movie), edit/delete own, pagination, report, moderation. Prevent script injection (plain text). Report phim/phụ đề/sai thông tin/lỗi phát/vi phạm; status PENDING/PROCESSING/RESOLVED/REJECTED và note không lộ thông tin nội bộ. Thông báo phim/tập mới theo bookmark/preferences, reply/comment, Admin broadcast/targeted, schedule local Nest scheduler, retry idempotent; read/unread, mark all, delete riêng, count. Privacy: không trả user email ở comment; mọi cache personal tách user và clear khi logout/refresh fail.

## 7. Admin Dashboard chức năng
- KPI người dùng/tăng mới, phim, tập, views, rating/comment, report pending; khoảng thời gian [from,to) timezone thống nhất; chart ngày/tuần/tháng, registration, genre distribution (phim nhiều genre có thể được đếm nhiều lần, ghi rõ), top popular/rated (min count có tài liệu), hoạt động gần đây từ audit. Số liệu DB thật, không dùng random.
- Catalog CRUD phim/mùa/tập/thể loại/quốc gia/người (cast/crew), publish/soft-delete/restore, video/subtitle/poster/backdrop/trailer upload, encode status, preview draft chỉ Admin.
- Quản lý users: search/filter/pagination, detail tối thiểu thông tin cần thiết, lock/unlock/deactivate, role, revoke sessions; protect last active Admin; không hiển thị secrets, không đọc lịch sử cá nhân không cần.
- Moderation: comment list/search/hide/unhide/soft-delete, review report; rating list/remove abusive theo ghi chú audit; movie report status + assignee/note; notification draft/target/broadcast/schedule/cancel/history; banners; typed Settings (site name, logo, favicon, contact email, comments toggle, video settings allowlist, privacy, terms, maintenance status; không sửa secrets qua UI); AuditLog diff safe, list filters; thao tác quan trọng confirmation toast và lưu audit server.
- Maintenance mode chỉ áp dụng public/viewing đã mô tả, không khóa Admin; local dev có cách khôi phục documented.

## 8. UI/UX và routes
Brand: MovieX logo chữ trắng X đỏ, #E50914, #09090B, #18181B, #27272A, #F5F5F5, #A1A1AA, Inter/Manrope. Dark cinematic, ảnh backdrop + gradient, bố cục hiện đại phản hồi nhanh, không làm copy chính xác sản phẩm khác. UI tiếng Việt. Desktop/mobile/tablet; navbar trên desktop (logo, home, movies, series, genres, countries, top, search, notifications, profile, list); mobile bottom nav hợp lý, responsive admin sidebar. Focus, keyboard, contrast, aria, aria-live, prefers-reduced-motion, poster fallback, skeleton/error/empty/retry/toast; không overflow ngoài carousel.
User routes: /, /movies, /series, /search, /browse, /movie/:slug, /watch/:episodeId, /login, /register, /verify-email, /forgot-password, /reset-password, /profile, /my-list, /history, /notifications, /terms, /privacy, 404. Có query filters/shareable URL, sticky nav gradient + solid on scroll, hero slider có pause/focus controls, horizontal carousel có buttons/swipe and keyboard controls, movie cards 2:3, IMDb chỉ nếu metadata hợp lệ; sections continue watching/top10/latest/featured/action/romance/horror/animation/sci-fi/ranked and recommendations based real endpoints. Auth routes/gates, details metadata/publish status, cast/crew, related, trailer, bookmarks/rating/comment/report, player controls. Profile/avatar/preferences and session management.
Admin routes /admin, /admin/movies, /admin/movies/:id, /admin/seasons, /admin/episodes, /admin/media, /admin/genres, /admin/countries, /admin/people, /admin/users, /admin/comments, /admin/ratings, /admin/reports, /admin/banners, /admin/notifications, /admin/settings, /admin/audit-logs. Responsive tables, pagination, filters, validated forms, modal, confirm destructive changes, preview, upload progress/errors, charts; Backend authorizes regardless frontend route.

## 9. Testing, security, acceptance
Validation global whitelist + forbid unknown, DTO query transformation, bounded pagination, consistent errors, rate limit, JWT guard, role/ownership, no secrets in log/API, salted BCrypt hash, local cookie caveat, CSRF on cookie operations, CORS allowlist or local proxy, XSS plain text, Prisma parameterized queries, protect upload/SSRF/traversal, authorization each media segment; no plaintext secrets. Avoid N+1 and expensive count scans using query selection/index; preload/cache artwork; invalidate TanStack Query appropriately. API docs non-secret.
Tests: unit, integration MySQL test DB, E2E Supertest, FE Vitest and Playwright, responsive accessibility manual tests. Cover register/verify/login/refresh/reuse/revoke/reset, user authorization, last admin, public unpublished, catalog filter/CRUD, streaming unauthorized/Range/HLS, history isolation/progress, bookmark duplicate, rating/comment/report ownership, notification schedule dedup, admin moderation/audit and KPI, full UI flows. Test seed isolated. Phase reports with evidence and failure details; never fake PASS.
Documentation local Windows PowerShell + macOS/Linux commands, .env.example no secrets, explicit MySQL setup/FFmpeg/SMTP, commands for dev/seed/test/build, SRS, Use Cases/ERD/Class/Activity/Sequence/System Architecture in PlantUML source, API contract, troubleshooting and feature-to-test matrix; keep docs aligned actual code. No deployment.
