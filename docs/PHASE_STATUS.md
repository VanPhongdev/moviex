# 10 · Kiểm thử và bàn giao local

14/12/2026 · Nhánh `chore/local-handover` từ main `a2e8622`. **71 ca riêng biệt đạt qua các lượt chạy. Còn BLOCKED S5.6**. Xem [kết quả, phiên bản, lỗi và giới hạn](TEST_REPORT.md) và [đối chiếu từng nhóm SPEC](REQUIREMENTS_TRACEABILITY.md).

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| Cài sạch và chạy local | PASS | npm.cmd ci --no-audit --no-fund, db:generate qua postinstall, 3 migration trên MySQL trống, diff không lệch, seed hai lần giữ hash và số lượng. Vite 5173, Nest 3000, health, ready, Swagger và JSON đều trả 200. |
| Build và hồi quy | PASS | npm run lint, npm run typecheck, npm run build, npm test 32/32, npm run test:db 28/28 trước ca mới, npm run test:media 8/8, npm run test:viewer và npm run test:admin -w apps/api mỗi bộ 1/1. Chạy lại activity và hai E2E 9/9 gồm ca mới 501 người nhận. |
| Quyền, bảo mật và dữ liệu | PASS | npm audit báo 0 tại thời điểm chạy. So metadata 161 handler, thử quyền, cạnh tranh, giới hạn, tệp lỗi, phục hồi và cổng bận. Kiểm tra Git và lockfile. Không thay migration hoặc dữ liệu dev. |
| Web, media và quản trị | PASS | Chrome trên Windows, MP4, HLS.js, phụ đề, tiếp tục ở phiên thứ hai, kiểm duyệt và xuất bản. Rà ảnh 390/768/1440 px. |
| Safari native HLS và PiP tương tác | BLOCKED | Cần Safari và trình duyệt có cửa sổ PiP thực để thử điều khiển phát, tua và quay lại. |
| Tài liệu, sơ đồ và truy vết | PASS | README, SRS, ma trận quyền, hướng dẫn User/Admin, API, quyết định, báo cáo, đối chiếu SPEC và 8 nguồn PlantUML. Kiểm tra đường dẫn nội bộ và cặp thẻ sơ đồ, chưa render. |

Tệp chính sửa ở apps/api/src/main.ts, modules/media/assets.ts, modules/activity/events.ts, apps/api/test và apps/web/src/features/catalog.tsx, player.tsx. Dùng [README](../README.md) để cấu hình MySQL local, env, tài khoản Admin, FFmpeg và dữ liệu mẫu. SMTP ngoài không áp dụng, DevOutbox đã thử trên đĩa. Chủ repo kiểm tra phần thiết bị còn thiếu và xem lại nhánh trước khi merge thủ công.

---

# 09 · Giao diện quản trị MovieX

14/12/2026 · Nhánh `feature/admin-dashboard` từ main `b21d631`. **PASS trên môi trường local đã kiểm tra**. Giai đoạn 08 đã merge. Chỉ dùng MySQL moviex_test cho kiểm thử và clip mẫu FFmpeg. Không đổi schema, migration, biến bí mật hoặc dữ liệu dev.

| Tiêu chí | Kết quả | Kiểm chứng |
|---|---|---|
| Quyền và bố cục | PASS | Chrome chuyển Guest sang đăng nhập, User thấy 403, Admin vào tổng quan. API từ chối đọc ảnh nháp không có Bearer. Bộ test DB kiểm tra khóa, đổi quyền, thu hồi và bảo vệ Admin cuối. Kiểm tra chiều rộng 390, 768, 1440 px, menu và Escape. |
| Danh mục, xuất bản, dữ liệu công khai | PASS | Tạo thể loại, quốc gia, nghệ sĩ, phim lẻ và phim bộ. Kiểm tra lỗi tên trắng từ API, phân công diễn viên và danh sách phim tham gia. Tạo mùa, tập, công khai và đọc chi tiết bằng phiên User khác. Tạo và sửa banner, xóa mềm phim, khôi phục về nháp. |
| Media | PASS | Upload PNG và MP4 qua giao diện, chạy worker thật trên job của fixture, kiểm tra READY, MP4 và HLS_MASTER, Chrome giải mã bản xem trước. Bộ test media kiểm tra bổ sung retry, cancel, quyền, tham chiếu, phụ đề, HLS và MP4. |
| Kiểm duyệt, thông báo, thống kê và cấu hình | PASS | Gỡ điểm, ẩn bình luận, ghi chú và tiếp nhận báo cáo, khóa tài khoản thử. Lên lịch thông báo cho tài khoản thử, kiểm tra SCHEDULED, SENT và DELIVERED. Lọc audit theo Admin, đọc KPI và kiểm tra giới hạn thời lượng. Bộ test API kiểm tra cài đặt, bảo trì, phân quyền và số liệu. |
| Build, test và hồi quy | PASS | `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` (13 Jest, 6 HTTP, 9 Vitest lúc đầu). Sau bổ sung kiểm thử kỳ UTC và GMT+7, `npm test -w apps/web` đạt 12/12. `npm run test:db` 28/28, 3 migration không drift. `npm run test:media` 8/8. Từ apps/api, `node --test dist/test/viewer.integration.js` 1/1. `npm run test:admin` 1/1. Tổng 69 test riêng biệt. |

Tệp chính ở `apps/web/src/admin/`, `apps/web/src/main.tsx`, `apps/web/src/services/`, API people và media, `apps/api/test/console.integration.ts`, package.json và lockfile. Xem [hướng dẫn](../README.md#quản-trị-trên-trình-duyệt), [contract](API_CONTRACT.md#web-quản-trị) và [quyết định](DECISIONS.md).

Giới hạn kiểm chứng gồm Chrome headless trên Windows, chưa kiểm tra Safari, Firefox, trình đọc màn hình hoặc mọi tổ hợp lỗi của từng biểu mẫu. Cảnh báo bỏ sửa áp dụng khi đóng form, bấm liên kết và rời tài liệu, chưa bao phủ mọi thao tác Back/Forward nội bộ. Lọc danh mục và bộ chọn quan hệ tải lần lượt các trang, chưa đo hiệu năng dữ liệu lớn. Vite cảnh báo chunk chính và HLS.js trên 500 kB. Dùng tài khoản ADMIN local để rà soát tại /admin trước khi merge thủ công.

---

# 08 · Frontend MovieX cho Guest và User

14/12/2026 · Nhánh `feature/viewer-experience` từ main `ff31aa6` sau khi merge giai đoạn 07. **PASS trong phạm vi local đã kiểm tra bằng Chrome headless.**

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| Nền tảng và API | PASS | npm run db:validate, db:status và db:drift. Ba migration hiện hành, không drift. npm run db:seed cập nhật mô tả mặc định và thể loại mẫu. node dist/scripts/media-sample.js từ apps/api xác nhận hai clip mẫu dev READY và PUBLISHED. Không reset. Bổ sung POST /auth/bootstrap, movieSlug khi cấp quyền phát và lọc ids cho bình luận của tôi. Không đổi schema hoặc khóa môi trường |
| Giao diện Guest | PASS | Sao chép banner, đối chiếu SHA-256 khớp bản gốc. 10 ảnh minh họa mới cho seed. Playwright chạy qua Vite proxy vào Nest và moviex_test, kiểm tra hero, cuộn hàng phim bằng bàn phím, tìm kiếm có gợi ý, chi tiết và chuyển Guest tới đăng nhập. Vitest kiểm tra query theo URL và giới hạn redirect |
| Đăng nhập, dữ liệu cá nhân | PASS | Đăng ký, xác minh bằng thư test trong RAM, đăng nhập, chấm điểm, thêm và sửa bình luận, báo cáo, đánh dấu đọc và xóa thông báo, xem hồ sơ. Đăng xuất, đăng nhập lại, kiểm tra danh sách và lịch sử, xác nhận xóa lịch sử. Vitest kiểm tra lỗi form, refresh đồng thời, 403, rollback bookmark và tách cache, thông báo |
| Player | PASS | FFmpeg tạo clip 12 giây trên test. Chrome phát MP4, tạm dừng ghi PUT history, tải lại về mốc đã lưu, chọn Auto và phát HLS qua master.m3u8 thật. Kiểm tra helper resume. Bộ media đối chiếu quyền, Range, VTT, nhiều phiên, xung đột revision và lượt xem |
| Responsive | PASS | Xem ảnh trang chủ và kiểm tra scrollWidth ở 390, 768, 1440 px với reduced motion. Kiểm tra thêm chiều rộng chi tiết, Player, hồ sơ và lịch sử ở 390 px. Luồng E2E kết thúc không có pageerror hoặc console.error |
| Build và hồi quy | PASS | npm run lint, npm run typecheck, npm run build, npm test (13 Jest, 6 HTTP và Vitest), npm test -w apps/web đạt 9/9 sau bổ sung test. npm run test:db đạt 28/28. Chạy lại node --test --test-concurrency=1 dist/test/mysql.integration.js dist/test/activity.integration.js dist/test/media.integration.js từ apps/api đạt 18/18, gồm 8 media. npm run test:viewer đạt 1/1. Tổng 65 test riêng biệt |

Đã sửa lỗi biên dịch ban đầu và lỗi ResizeObserver đọc phần tử đã tháo khi rời trang. Một lượt tạo clip báo BadRequest từ tiến trình FFmpeg, chạy lại bộ viewer riêng qua node --test dist/test/viewer.integration.js thành công. Vite cảnh báo chunk chính và HLS.js trên 500 kB sau minify. Player và HLS.js tải tách riêng.

Tệp chính ở `apps/web/src/main.tsx`, `theme.css`, `ui.tsx`, `features/`, `services/`, `assets/`, `viewer.test.tsx`, `apps/api/test/viewer.integration.ts`, `apps/api/prisma/catalog.ts` và module auth, activity, media. Xem [README](../README.md), [contract](API_CONTRACT.md#web-guestuser) và [quyết định](DECISIONS.md).

Chưa kiểm thử trực tiếp trên browser với Safari/iOS và thiết bị cảm ứng thật, PiP và toàn màn hình, HLS native và từng mức chất lượng, bật tắt phụ đề, tự chuyển tập, gia hạn sau 14 phút, nhiều tab, lỗi 401/403 và bảo trì trực tiếp trong UI. Chưa chạy toàn bộ biến thể lọc, trailer, thao tác avatar, tùy chọn, đổi mật khẩu, thu hồi phiên, reset qua thư, trả lời và xóa bình luận bằng trình duyệt. Một số luồng có test API hoặc component riêng. Chưa đánh giá bằng trình đọc màn hình. Khi trình duyệt không hỗ trợ Web Locks, chỉ gộp refresh trong một tab.

Chủ repo kiểm tra và merge thủ công khi chấp thuận. Máy mới cần env local, MySQL, seed, FFmpeg và media:sample để xem clip mẫu. Không triển khai UI Admin hay bắt đầu giai đoạn sau.

# 07 · API quản trị, thống kê và audit

14/12/2026 · `feature/admin-console` từ main `00df59d`, sau khi merge bước 06 · **PASS trong phạm vi backend local**.

| Tiêu chí | Kết quả | Kiểm chứng |
|---|---|---|
| MySQL, Prisma | PASS | npm run db:validate, db:status và db:drift. Ba migration hiện hành trên moviex_dev. test:db kiểm tra migrate, status và drift trên moviex_test. Không drift, không reset, không cần đổi schema, lockfile hay biến môi trường |
| Swagger và phân quyền | PASS | Supertest kiểm tra OpenAPI, Guest 401, User 403 và Admin 200 trên 18 đường GET, cả credits và subtitles có định nghĩa PUT. User không đổi role bằng request trực tiếp |
| Quản trị tài khoản | PASS | Hai Admin cùng tự khóa và tự hạ quyền nhận một 200, một 409, còn đúng một Admin đã xác minh. Kiểm tra chặn vô hiệu hóa Admin cuối, khóa, mở khóa, deactivate, restore, đổi role và thu hồi phiên thật |
| Kiểm duyệt và audit | PASS | Ẩn, hiện lại và xóa mềm bình luận, xóa điểm có lý do và kiểm tra lại trung bình. Kiểm tra phân công, chuyển trạng thái báo cáo phim và bình luận, ghi chú riêng, trường audit an toàn, API chỉ đọc và audit catalog trong giao dịch |
| Phân phối thông báo | PASS | Kiểm tra draft, trùng key, hủy, lịch đến hạn sau khởi động lại Nest, hai lượt xử lý đồng thời, từ chối nhận, FAILED, retry, broadcast toàn bộ và theo ID. Đối chiếu số lần gửi, audit và hộp thư |
| Settings và bảo trì | PASS | Từ chối khóa lạ, sai kiểu, HTML và ảnh sai. Upload LOGO và FAVICON qua FFmpeg, chặn xóa ảnh đang dùng, thử giới hạn video. Ẩn cấu hình upload ở public. Bảo trì chặn catalog và ticket xem cũ của User, giữ health, quản trị và playback Admin |
| Dashboard | PASS | Fixture MySQL có hai view trong kỳ và một view đúng biên to bị loại, một đăng ký, một bình luận, hai điểm 6 và 10 cho trung bình 8. Đối chiếu tổng, nhóm thể loại, thay đổi pending, tuần UTC, phân trang và từ chối khoảng quá dài |
| Hồi quy 01–06 | PASS | npm run lint, npm run typecheck, npm run build, git diff --check. npm test đạt 13 Jest + 6 HTTP + 3 Vitest. npm run test:db đạt 28/28 gồm 7 admin, 6 activity, 6 auth, 5 catalog, 4 DB. npm run test:media đạt 8/8 với FFmpeg và Chrome thật. Tổng 58 kiểm thử, không bỏ qua |

Mã chính trong `apps/api/src/modules/admin/`, `common/audit.ts`, `common/settings.ts` và các điểm tích hợp auth, catalog, activity, media. Bộ test trong `apps/api/test/{admin,catalog,media}.integration.ts`. Đã cập nhật [hợp đồng](API_CONTRACT.md#quản-trị-nâng-cao), [quyết định](DECISIONS.md), README và tài liệu phạm vi.

Không có blocker local. Broadcast chạy trong tiến trình Nest, giao nội bộ theo tùy chọn, chưa đo tải lớn. Kiểm thử khởi động lại dùng đóng và tạo lại ứng dụng Nest trên cùng MySQL, chưa thử ngắt nguồn giữa giao dịch. Audit chỉ lưu trường chọn lọc. Chưa dựng giao diện Admin. Chủ repo kiểm tra và merge thủ công nếu chấp thuận. Dừng trước giai đoạn 08.

# 06 · Cá nhân hóa, tương tác và thông báo

14/12/2026 · `feature/user-activity` từ main `3746cde` đã merge bước 05 · **PASS trong phạm vi backend local**.

| Tiêu chí | Kết quả | Kiểm chứng |
|---|---|---|
| Tiền đề và MySQL | PASS | npm run db:validate, db:generate, db:docs, db:test:migrate, db:migrate, db:status, db:drift. Ba migration trên moviex_dev và moviex_test, không drift. 31 bảng nghiệp vụ và 51 khóa ngoại. Không reset DB |
| Bookmark và đề xuất | PASS | Supertest ghi đồng thời, thêm/gỡ lặp, phiên đăng nhập thứ hai, lọc và sắp xếp, ẩn phim nháp và phim ngừng công khai. Kiểm tra thứ tự trending khi chưa có dữ liệu, ưu tiên thể loại và xử lý điểm thấp |
| Tiến độ và lượt xem | PASS | Hai phiên cùng revision cho một 200 và một 409. Từ chối số giây âm, vượt thời lượng hoặc tự gửi duration. Chọn đúng tập mới nhất trong phim bộ, xem lại từ đầu, xóa một hoặc tất cả và từ chối ghi cũ sau xóa. Lượt xem giữ nguyên khi xóa lịch sử. Hồi quy chống trùng view sau refresh |
| Điểm, bình luận, báo cáo | PASS | Kiểm tra điểm 1–10, khóa ghép, cập nhật, xóa và trung bình thật trên catalog. Từ chối sửa/xóa khác chủ, trả lời khác phim, HTML và trường kiểm duyệt. Ẩn cả nhánh khi ẩn bình luận gốc. Gửi hai report đồng thời nhận 201 và 409, xem trạng thái đúng chủ. Giới hạn tần suất trả 429 |
| Thông báo cá nhân | PASS | Kiểm tra publish phim và tập, reply, tắt nhận theo tùy chọn, chống gửi lặp, đọc một hoặc tất cả, số chưa đọc, kiểm tra quyền ID và hai người nhận cùng thông báo nhưng xóa độc lập |
| Hợp đồng, xác thực và hồi quy | PASS | Kiểm tra Swagger, Guest, khóa tài khoản và quyền từng người. npm run lint, npm run typecheck, npm run build đều đạt. npm test đạt 13 Jest, 6 HTTP, 3 Vitest. npm run test:db đạt 21/21 gồm 6 activity, 6 auth, 5 catalog, 4 DB. npm run test:media đạt 7/7 với FFmpeg và Chrome thật. Tổng 50 kiểm thử, không bỏ qua |

Mã chính trong `apps/api/src/modules/activity/`, tích hợp catalog và Nest bootstrap. Migration `20261214000200_activity` bổ sung phiên bản lịch sử và hai chỉ mục tra cứu báo cáo. Kiểm thử ở `apps/api/test/activity.integration.ts` và `media.integration.ts`. Cập nhật README, [contract](API_CONTRACT.md#cá-nhân-hóa-và-tương-tác), [quyết định](DECISIONS.md), ERD, từ điển dữ liệu và tài liệu phạm vi.

Không có blocker local, dependency hoặc biến môi trường mới. Chưa đo tải phân phối thông báo lớn. Phiên bản lịch sử dùng chung trên tài khoản, nên ghi song song khác tập cũng có thể trả 409. Quy tắc cache và autosave dành cho frontend, chưa dựng UI. Chưa triển khai kiểm duyệt Admin, xử lý report hoặc lập lịch gửi thông báo. Chủ repo kiểm tra và merge thủ công khi chấp thuận. Dừng trước bước 07.

# 05 · Upload, chuyển mã và phát media

14/12/2026 · `feature/media-streaming` từ main `1e9efb9` đã merge catalog · **PASS cho backend và kiểm thử trình duyệt local**.

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| Tiền đề và migration | PASS | FFmpeg, FFprobe 9.1 portable trong storage/tools, ZIP đối chiếu SHA-256. npm run db:validate, db:generate, db:docs, db:test:migrate, db:migrate, db:status, db:drift. Hai migration trên MySQL dev/test, không drift, không reset |
| Clip, MP4, HLS và VTT | PASS | npm run media:sample chạy lại giữ cùng hai job. demo-movie-0-episode-0 và demo-movie-1-episode-1 đều READY, PUBLISHED, 8 giây. FFprobe kiểm tra trực tiếp cả hai MP4 640×360 và segment 640×360, 426×240, 256×144, cùng H.264/AAC |
| Upload, storage, worker | PASS | Test file giả, MIME sai, vượt giới hạn, VTT có thẻ, avatar theo chủ, artwork và trailer của draft, xóa asset đang dùng, traversal và junction. Kiểm tra chống trùng, tranh chấp claim, khôi phục job quá hạn, hủy, retry, thiếu executable và chặn publish sớm |
| Quyền phát | PASS | Supertest kiểm tra Guest, preview Admin, ticket giả hoặc sai tập, khóa, revoke, unpublish, HEAD, 206, 416, playlist, các segment, phụ đề, lượt xem không trùng và trạng thái phim lẻ. Kiểm tra Swagger và hai phim dev qua Nest trên cổng tạm, MP4 không cookie trả 401 |
| Trình duyệt | PASS | npm run test:media đạt 6/6 trên moviex_test. Chrome headless phát MP4 native và HLS.js qua Nest thật, kiểm tra currentTime tăng và có chiều rộng video. Không bỏ qua test Chrome |
| Phân tích tĩnh và hồi quy | PASS | npm run lint, npm run typecheck, npm run build. npm test đạt 13 Jest, 6 HTTP, 3 Vitest. npm run test:db đạt 15/15 gồm auth, catalog, MySQL. Tổng cộng 43 kiểm thử tính cả media |

Lần chạy media đầu hoàn thành các assertion nhưng tiến trình giữ timer sau lỗi spawn. Đã dừng tiến trình test sau khi dọn fixture, sửa dọn timer ở cả error và close, chạy lại thành công với exit code 0. Lần cuối kiểm tra thêm đồng bộ trạng thái input khi cạn số lần thử, xoay refresh token rồi tải playlist bằng ticket cũ, cấp ticket mới và tải segment, chống ghi trùng lượt sau refresh.

Mã chính ở `apps/api/src/modules/media/`, `apps/api/scripts/media-sample.ts`, `apps/api/test/media.integration.ts` và migration `transcode_metadata`. Cập nhật bootstrap, catalog, avatar, ví dụ env, lockfile, [API](API_CONTRACT.md), [quyết định](DECISIONS.md), README và [hướng dẫn media](MEDIA_LOCAL.md).

Không có blocker local. Chưa có Player React, lịch sử xem, chọn nhiều audio, DRM hoặc đo tải video dài. Ticket nằm trong RAM, cần cấp lại khi restart. Chưa thử mất điện thật, kiểm tra phục hồi bằng job có heartbeat quá hạn trên MySQL test. Dọn tệp không tham chiếu sau sự cố theo hướng dẫn media.

Chủ repo kiểm tra và merge thủ công khi chấp thuận. Trên máy mới cần cài công cụ media, migrate và chạy media:sample sau seed. Không đưa binary, thư mục storage hoặc .env thật lên Git. Dừng trước giai đoạn 06.

# 04 · Backend danh mục phim và quản trị nội dung

14/12/2026 · `feature/movie-catalog` từ main `d1e861e` đã merge Auth · **PASS trong phạm vi backend local**.

| Tiêu chí | Kết quả | Kiểm chứng |
|---|---|---|
| Tiền đề, schema và hồi quy | PASS | `npm run db:status`, `npm run db:drift`, `npm run db:validate` đạt trên cấu hình local. Không có thay đổi schema, migration, seed hay dependency |
| Guest và User chỉ thấy phim công khai | PASS | Supertest kiểm tra list, detail, related, search, suggestions, featured, latest, trending, mùa, tập và banner khi nháp, ẩn, xóa và phục hồi. Kiểm tra lịch UTC, ẩn asset riêng tư và trường nội bộ |
| RBAC, CRUD và audit | PASS | Guest 401, User 403, Admin 200 trên bảy nhóm quản trị. Tạo, sửa, preview, publish/unpublish, xóa mềm, restore, từ chối slug trùng, FK sai và xóa dữ liệu còn tham chiếu. Kiểm tra rollback quan hệ, audit, tập 0 và hoán đổi tập trong cùng mùa |
| Lọc, phân trang, xếp hạng | PASS | MySQL EXPLAIN kiểm tra chỉ mục khả dụng. Kiểm tra nhiều credit và thể loại cùng khớp, số lượng, trang trống, hòa điểm, lượt xem trong và ngoài 7 ngày, rating đã xóa |
| Hợp đồng và media | PASS | Kiểm tra OpenAPI body/query và mã HTTP. GET qua Nest 3000 và proxy Vite 5173 cho 10 phim, 3 banner, 4 phim khớp ví dụ lọc trong contract. Chi tiết demo-movie-10 trả 404, admin/movies không token trả 401. Phim công khai báo PENDING và playable=false |
| Phân tích tĩnh và build | PASS | `npm run lint`, `npm run typecheck`, `npm run build` từ root cho cả API và web |
| Hồi quy tự động | PASS | `npm test` đạt 13 Jest, 6 HTTP và 3 Vitest. `npm run test:db` đạt 15/15 trên moviex_test, gồm 6 auth, 5 catalog, 4 DB. Không có migration chờ hay drift trên test |

Mã chính ở `apps/api/src/modules/catalog/`, đăng ký qua `apps/api/src/app.ts`. Thông báo 409 dùng chung trong `common/http.ts`. `apps/api/package.json` đưa `test/catalog.integration.ts` vào bộ hồi quy. Test kiểm tra đúng moviex_test trước khi seed và dọn fixture theo ID hoặc tiền tố ngẫu nhiên. Không reset DB dev.

Không có blocker cho bước 04. Chưa kiểm thử tải lớn, phát video, upload hoặc nguồn READY thật. Chưa xây dựng giao diện danh mục. Không cần thêm biến môi trường. Chủ repo kiểm tra [hợp đồng](API_CONTRACT.md), thử theo [README](../README.md) và merge thủ công khi chấp thuận. Dừng trước bước 05.

# 03 · Xác thực, tài khoản và phân quyền

14/12/2026 · `feature/account-auth` từ main 338a470 · **PASS trong phạm vi API local và dev outbox**. Đã xác nhận merge bước 02. Không thay đổi migration hoặc seed dev.

| Tiêu chí | Kết quả | Kiểm chứng |
|---|---|---|
| Môi trường và hồi quy 01–02 | PASS | npm run db:status, db:drift và db:validate. MySQL local 3306, không drift. npm run auth:keys chạy hai lần, sáu khóa khác nhau giữa hai env. npm audit --audit-level=moderate báo 0 lỗ hổng |
| Build và phân tích tĩnh | PASS | npm run lint, npm run typecheck, npm run build từ root đều thành công |
| Unit, HTTP, web | PASS | npm test đạt 13 Jest, 6 node:test + Supertest, 3 Vitest. Kiểm tra giới hạn UTF-8, cấu hình, thư mã hóa trên đĩa, phát hiện chỉnh sửa, health 503, CORS, OpenAPI, liên kết web và hồi quy kết nối |
| Đăng ký và khôi phục | PASS | npm run test:db đạt 10/10 trên moviex_test, gồm 6 nhóm auth và 4 nhóm DB cũ. Kiểm tra trùng email đồng thời, chưa xác minh, sai mật khẩu, cooldown, token hết hạn, dùng lại, reset và đổi mật khẩu vô hiệu phiên |
| JWT, cookie, CSRF và thu hồi | PASS | Kiểm tra chữ ký, hạn, issuer, audience, thuật toán, Origin thiếu/sai, HttpOnly, Strict, path, refresh hết hạn, rotation, replay đồng thời, revoke, logout một và tất cả, lock, throttle 429 |
| RBAC và riêng tư | PASS | Probe Admin lần lượt 401/403/204. Chặn đổi role, email, state, chặn thu hồi phiên người khác. Cập nhật tên, avatar mẫu, preferences. Kiểm tra qua Vite trên dev trả 404 cho probe, 401 cho users/me thiếu JWT, 200 cho readiness và Swagger |

Lần chạy đầu bộ HTTP trong Jest FAIL vì nạp CommonJS/ESM của throttler trên Node 22. Đã chuyển smoke HTTP sang node:test và chạy lại toàn bộ thành công. Jest vẫn cảnh báo VM modules thử nghiệm.

**Tệp chính** gồm apps/api/src/modules/auth và users, bootstrap, config, common, scripts, env mẫu, test, apps/web/src/features/auth, main.tsx, vite.config.ts, manifests, lockfile, README và tài liệu API, kiến trúc, quyết định, ma trận quyền.

**Giới hạn**. Supertest dùng adapter thư trong RAM. Unit test kiểm tra ghi đọc file mã hóa thực trong thư mục tạm. Chưa thao tác clipboard thật hay chạy trình duyệt đầu cuối. Không gửi thư ngoài, không tích hợp SMTP. Chỉ có hai trang nhận liên kết. Không triển khai giao diện tài khoản đầy đủ hay upload. Đọc README để tạo khóa ở máy khác và cấu hình Admin tùy chọn. Chủ repo kiểm tra và merge thủ công trước bước tiếp theo.

---

# 02 · MySQL, Prisma và seed

### Kiểm tra lại cấu hình từ tệp · 14/12/2026

- FAIL trước sửa trên MySQL local cổng 3306. Prisma CLI đọc được .env nhưng validateEnv loại DATABASE_URL khi Nest nạp file. Tiến trình thoát trước khi mở cổng 3000. Lần kiểm thử trên instance tạm đã có sẵn biến môi trường trong shell.
- PASS sau khi khai báo cả hai URL trong schema cấu hình. npm run dev và Invoke-RestMethod trả status ok tại /api/v1/health/ready qua cổng 3000 và 5173. npm run db:status và npm run db:drift xác nhận moviex_dev đã cập nhật. Đọc được 12 phim, không chạy lại seed dev.
- PASS npm run lint, npm run typecheck, npm run build, npm test (16 Jest, 1 Vitest), npm run test:db (4/4 trên moviex_test). Không đổi schema, migration hay hợp đồng HTTP.

### Kiểm tra ban đầu

**PASS trên MySQL local cô lập, 19/19 test đạt.** Instance tạm đã shutdown, thông tin kết nối tạm đã được dọn. Dịch vụ MySQL ban đầu vẫn Running. Không reset hoặc xóa database.

14/12/2026 · `feature/mysql-persistence` từ main 74f1d33. Đầu vào 01 đã có trong main. Đã đọc SPEC, AGENTS, tài liệu và mã nguồn. Thử nghiệm trên Windows, Node 22.19.0, npm 10.9.3, Prisma 7.10.1. Máy có dịch vụ MySQL nhưng không có URL dự án. Đã dùng instance MySQL Community 8.4.7 riêng trên loopback cổng 34329, thư mục dữ liệu tạm mới, hai tài khoản khác nhau cho moviex_dev và moviex_test. Không truy cập dữ liệu dịch vụ MySQL có sẵn.

| Tiêu chí | Kết quả | Lệnh và bằng chứng |
|---|---|---|
| Cài đặt, validate, generate | PASS | npm ci tạo client qua postinstall, 0 lỗ hổng theo npm. npm run db:validate và npm run db:generate thành công |
| Migration từ trống | PASS | prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script với prisma.config.ts, bổ sung CHECK vào SQL. npm run db:migrate và npm run db:test:migrate áp dụng 20261214000100_initial trên hai DB mới |
| Lịch sử và drift | PASS | npm run db:status, npm run db:drift trên dev và migrate status, migrate diff --exit-code trên test đều xác nhận đã cập nhật, không khác biệt Prisma nhận biết |
| Seed | PASS | npm run db:seed hai lần trên dev. SQL đối chiếu 8 phim lẻ, 4 bộ, 2 draft, 12 mùa, 20 tập, 5 thể loại, 3 quốc gia, 6 người, 24 credit, 3 banner và 3 setting. Không có nguồn phát, rating hay lượt xem. Test seed lại với mật khẩu Admin khác giữ nguyên hash và số lượng |
| Tách DB | PASS | Gán TEST_DATABASE_URL bằng URL dev của instance tạm rồi chạy npm run db:test:migrate, nhận exit 1 ngay khi đọc config như dự kiến. Test không fallback sang DATABASE_URL, không clear/reset DB |
| Kiểm thử tích hợp | PASS | npm run test:db đạt 4/4 nhóm. Kiểm tra seed, FK và unique của rating/bookmark/history, giới hạn điểm, tập sai loại hoặc số, reply khác phim, RESTRICT khi xóa user, chống trùng delivery, notification, view, job, request, readiness và ERD |
| Nest và hồi quy | PASS | npm run lint, npm run typecheck, npm run build, npm test đạt 14 Jest và 1 Vitest. Supertest với bản build trên dev trả 200 ở health, readiness và docs-json. Khi trỏ cổng đóng, readiness trả JSON 503 không chứa DSN và liveness vẫn 200 |
| ERD và hướng dẫn | PASS | npm run db:docs tạo DB_ERD.puml và DB_DICTIONARY.md. Đối chiếu với information_schema khớp 31 bảng và 51 FK, bỏ qua _prisma_migrations. Dùng Node kiểm tra tên lệnh npm run trong README |

### Lưu ý vận hành

- Prisma engine từng gặp spawn EPERM trong sandbox và không sinh SQL khi thiếu datasource. Đã chạy lại với config có URL local và xác nhận SQL bằng việc áp dụng lên DB trống. Đã sửa tên quan hệ countries sau lỗi typecheck và sửa bộ sinh tài liệu trước khi kiểm tra lại.
- Tệp chính gồm apps/api/prisma, prisma.config.ts, prisma.test.config.ts, src/config/database.ts, src/database, modules/health, test, env mẫu, package manifests, lockfile, README và docs. Không track .env hoặc Prisma Client sinh tự động.
- Chủ repo cần tạo DB và tài khoản riêng theo README, điền apps/api/.env và .env.test rồi chạy migration, seed và test:db trên máy sử dụng thường xuyên. Admin tùy chọn. Chưa kiểm thử trên Linux/macOS, chưa render PlantUML hoặc chạy quy trình tạo migration tiếp theo. Không có auth, media, SMTP hay FFmpeg trong phạm vi này.

---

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
