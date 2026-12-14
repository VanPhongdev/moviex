# Hợp đồng HTTP MovieX

## Đã triển khai · 01–05

Base local `http://127.0.0.1:3000/api/v1`. Vite chuyển tiếp nguyên đường dẫn.
OpenAPI sinh từ controller và DTO tại [JSON](http://127.0.0.1:3000/api/docs-json), [Swagger UI](http://127.0.0.1:3000/api/docs). Đây là nguồn đối chiếu khi chạy.

| Phương thức | Đường dẫn tương đối | Quyền | HTTP 200 |
|---|---|---|---|
| GET | /health | Công khai | `{"status":"ok"}` xác nhận tiến trình trả lời HTTP, không kiểm tra DB hay media |
| GET | /health/ready | Công khai | `{"status":"ok"}` sau khi Prisma đọc được bảng SystemSetting, kể cả khi bảng trống |

Readiness trả HTTP 503 nếu MySQL hoặc bảng chưa sẵn sàng. Body gồm code `HTTP_503`, message `Lỗi máy chủ` và requestId. Không trả host, tên DB, URL, lỗi driver hay số bản ghi. Kiểm tra này không thay thế migrate status và kiểm tra drift. Web hiện hiển thị trạng thái HTTP từ /health.

### Tài khoản và phiên

Base `/api/v1`. Gửi JSON với Content-Type application/json. DTO từ chối trường lạ. Tất cả response có Cache-Control no-store. Ký hiệu B yêu cầu Authorization Bearer, O yêu cầu header Origin bằng chính xác WEB_ORIGIN, C sử dụng cookie moviex_refresh. Tên trường phân biệt hoa thường.

| Phương thức và đường dẫn | Quyền | JSON đầu vào | Kết quả |
|---|---|---|---|
| POST /auth/register | Public | displayName, email, password | 202 message, 409 trùng email, 503 nếu không ghi được thư |
| POST /auth/verify-email | Public | token | 204, 400 nếu sai, hết hạn hoặc đã dùng |
| POST /auth/resend-verification | Public | email | 202 message chung |
| POST /auth/login | O | email, password | 200 accessToken, expiresIn và Set-Cookie. 401 nếu sai, chưa xác minh, bị khóa hoặc ngừng hoạt động |
| POST /auth/refresh | O C | Không | 200 như login, 401 nếu phiên không hợp lệ, bị thu hồi hoặc replay |
| POST /auth/logout | O C | Không | 204 thu hồi phiên cookie và xóa cookie, idempotent |
| POST /auth/logout-all | B O | Không | 204 thu hồi tất cả phiên và xóa cookie |
| POST /auth/forgot-password | Public | email | 202 message chung, không xác nhận email tồn tại hoặc thư đã được gửi |
| POST /auth/reset-password | Public | token, newPassword | 204 thu hồi mọi phiên, 400 nếu token không hợp lệ |
| POST /auth/change-password | B O | currentPassword, newPassword | 204 thu hồi mọi phiên và xóa cookie, 401 sai mật khẩu hiện tại |
| GET /users/me | B | Không | 200 Profile |
| PATCH /users/me | B | displayName | 200 Profile. Email, role, state và avatarId không được cập nhật ở đây |
| PUT /users/me/avatar | B | avatar thuộc sun, moon, star | 200 Profile. Chỉ hỗ trợ ảnh mẫu |
| PATCH /users/me/preferences | B | Ít nhất một boolean releases, replies, broadcasts | 200 ba tùy chọn |
| GET /users/me/sessions | B | Không | 200 mảng phiên đang hoạt động của chính mình |
| DELETE /users/me/sessions/:id | B | UUID phiên trong URL | 204, 404 nếu không thuộc tài khoản hoặc đã thu hồi |
| GET /test/admin | B ADMIN, chỉ NODE_ENV=test | Không | 204 Admin, 403 User, 401 Guest. Ngoài test trả 404 |

- Profile có id, email, displayName, role, verifiedAt, avatar (data URI, URL riêng cần Bearer hoặc null), preferences. Phiên có id ổn định theo family, current, createdAt của lần cấp hiện tại, expiresAt, lastUsedAt. Không gửi hash hoặc thông tin tài khoản khác.
- Email trim và viết thường, tối đa 254 ký tự. Tên trim, 1–80 ký tự. Mật khẩu tối thiểu 12 ký tự, tối đa 72 byte UTF-8, không toàn khoảng trắng hoặc chứa NUL. Token thư dạng base64url 43 ký tự. Xác minh trong 60 phút, reset trong 15 phút. Yêu cầu gửi lại trong 60 giây không tạo thư mới.
- Access có expiresIn 600 giây. Refresh chỉ ở cookie host-only HttpOnly SameSite=Strict, Path=/api/v1/auth, không Secure trên HTTP local, hạn tuyệt đối 30 ngày. Dùng cùng host qua Vite, credentials include. Mỗi refresh thay cookie và vô hiệu access cũ. Chỉ gửi một refresh tại một thời điểm, kể cả giữa các tab. Replay thu hồi toàn bộ family. Không lưu token trong localStorage.
- Thiếu hoặc sai Origin trên O trả 403. Các đường auth giới hạn 12 lần/phút/IP/route, refresh 30. Vượt ngưỡng trả 429. Không truyền token bằng query string. Dùng fragment trên web, POST token trong body. OpenAPI trên dev không có route kiểm thử Admin.

### Kiểu dữ liệu

Schema nội bộ và enum xem [từ điển](DB_DICTIONARY.md). DTO chỉ chọn trường được phép, ID CUID hoặc chuỗi seed giữ nguyên kiểu string. BigInt như sizeBytes thành chuỗi thập phân, Decimal điểm và phần trăm thành JSON number trong phạm vi hữu hạn. Enum dùng chữ hoa như MOVIE, TV_SERIES, DRAFT, PUBLISHED. Không serialize trực tiếp Prisma model. Không trả hash, khóa storage, audit metadata nội bộ hoặc URL nguồn private. Episode thuộc Season, từ Season suy ra Movie. Mùa kỹ thuật 0 không hiện trong danh sách mùa.

Mỗi request nhận `X-Request-Id` UUID do server cấp. Health dùng `Cache-Control: no-store`.
Thành công trả trực tiếp JSON DTO. Lỗi trả HTTP 4xx/5xx với `{"code":"HTTP_404","message":"Không tìm thấy tài nguyên","requestId":"<uuid>"}`.
Không phản chiếu input, stack hay token. Khi thêm DTO đầu vào, `details?` dự kiến là danh sách `{field,message}` an toàn cho form. Mã 400 cho input sai, 401 thiếu xác thực, 403 thiếu quyền, 404 không thấy hoặc cần ẩn, 409 xung đột, 429 vượt giới hạn, 500 lỗi nội bộ.

## Danh mục phim

Base `/api/v1`. Các GET dưới đây dùng được cho Guest, User và Admin. Cùng áp dụng điều kiện PUBLISHED và chưa xóa cho phim và các cấp cha của tập. Truy vấn chi tiết hoặc quan hệ của phim ẩn trả 404.

| GET | Kết quả |
|---|---|
| /movies, /movies/search | Trang phim theo bộ lọc |
| /movies/featured, /movies/latest, /movies/trending | Phim có cờ featured, mới công khai, nhiều lượt xem trong 7 ngày qua |
| /movies/suggestions | Bắt buộc q, trả trang phim để lấy title, slug, posterId |
| /movies/:slug | Chi tiết gồm synopsis, credits kèm person, trailerId, imdbId, imdbScore, seasons kèm episodes và feature |
| /movies/:slug/related | Có chung thể loại, loại chính phim đó |
| /movies/:id/seasons, /seasons/:id/episodes | Trang mùa hoặc tập TV theo number tăng dần. Dùng ID thay vì slug |
| /genres, /countries, /people | Trang dữ liệu chưa xóa, q theo tên tùy chọn, thứ tự name rồi id tăng dần |
| /banners/active | Banner bật, chưa xóa, phim công khai, activeFrom ≤ hiện tại < activeTo hoặc chưa đặt ngày kết thúc. Theo position rồi id tăng dần |

Danh sách nhận page 1–1000000 và limit 1–100. Mặc định là 1 và 20. Ví dụ `GET /movies?genre=demo-genre-0,demo-genre-1&kind=MOVIE&sort=rating&page=1&limit=5`. Kết quả khi không khớp là `{"items":[],"total":0,"page":1,"limit":5,"totalPages":0}`. Trang vượt cuối vẫn giữ tổng thực.

- /movies, search, featured, latest và trending nhận q dài 1–100 ký tự sau trim (tên phim, tên gốc, diễn viên hoặc đạo diễn), genre và country (tối đa 20 slug cách nhau bằng dấu phẩy, khớp bất kỳ trong nhóm), year, kind (MOVIE, TV_SERIES), releaseStatus (UPCOMING, ONGOING, COMPLETED), quality (SD, HD, FHD, UHD, 4K, 480p, 720p, 1080p, 2160p). Các nhóm kết hợp bằng AND.
- sort mặc định latest theo publishedAt DESC, id DESC. popular ưu tiên số sự kiện xem từ trước tới nay. rating ưu tiên điểm trung bình rồi số đánh giá chưa xóa, giảm dần. Mọi trường hợp hòa dùng thứ tự latest. Hai route latest và trending cố định thứ tự riêng. Nếu chưa có lượt xem, trending trả thứ tự latest.
- Mỗi phim có id, slug, title, originalTitle, kind, releaseYear, releaseDate, durationSeconds, language, ageRating, quality, releaseStatus, featured, publishedAt, genres và countries (id, name, slug), posterId, backdropId, ratingCount và ratingAverage (null nếu chưa có điểm). Danh sách thêm views theo cửa sổ tương ứng. Phim có ít nhất một tập công khai với MP4 READY trả `{"availability":"READY","playable":true}`, còn lại PENDING và false. ID ảnh/trailer thiếu hoặc không hợp lệ trả null. Phim lẻ ẩn mùa kỹ thuật, feature là null nếu tập chưa công khai.

### Quản trị nội dung

Yêu cầu Bearer ADMIN. Với R thuộc movies, genres, countries, people, seasons, episodes, banners, dùng các đường dẫn sau.

| Phương thức | Kết quả |
|---|---|
| GET /admin/R | Trang theo page, limit, gồm bản xóa mềm, updatedAt rồi id giảm dần |
| POST /admin/R | 201 bản ghi mới |
| GET, PATCH, DELETE /admin/R/:id | 200 bản ghi theo ID, sau sửa hoặc sau xóa mềm |
| POST /admin/R/:id/restore | 200 khôi phục, phim/mùa/tập về DRAFT, banner tắt |
| POST /admin/{movies,seasons,episodes}/:id/{publish,unpublish} | 200 thay trạng thái, không cần body |
| GET /admin/movies/:id/preview | Như chi tiết Admin, gồm cả quan hệ nháp |
| PUT /admin/movies/:id/credits | 200 phim sau khi thay danh sách credit. Mảng rỗng xóa các phân công |
| PUT /admin/seasons/:id/episodes/order | 200 trả id mùa và episodes gồm id, number. Body `{"episodeIds":["id-b","id-a"]}` sắp 2–100 tập khác nhau cùng mùa vào các vị trí đã chọn |

Ví dụ POST /admin/movies tạo bản nháp hư cấu

```json
{
  "slug": "phia-ben-doi", "title": "Phía bên đồi", "kind": "MOVIE",
  "synopsis": "Hai chị em tìm lại khu vườn cũ.", "language": "vi",
  "releaseYear": 2025, "releaseDate": "2025-06-10", "durationSeconds": 5100,
  "ageRating": "P", "quality": "HD", "genreIds": ["demo-genre-0"]
}
```

- Phim bắt buộc slug, title, synopsis, kind, releaseYear (1888 đến năm UTC hiện tại cộng 10), language, ageRating (P, K, T13, T16, T18). releaseDate cùng năm, durationSeconds 1–86400. Có thể thêm originalTitle, releaseStatus, featured, posterId, backdropId, trailerId, genreIds, countryIds và credits. PATCH ví dụ `{"featured":true,"countryIds":[]}`. Bỏ qua trường để giữ giá trị, gửi mảng để thay toàn bộ. slug và kind của phim cố định. Không dùng slug trùng route tĩnh.
- Credit ví dụ `{"credits":[{"personId":"id-nguoi","role":"ACTOR","characterName":"Lan","position":0}]}`. Hỗ trợ ACTOR, DIRECTOR, WRITER, PRODUCER, CREW. Tối đa 150 phân công, position mặc định theo thứ tự gửi.
- Genres và countries cần name, slug. People cần name, có thể gửi bio, birthDate, nationalityId, imageId. Không cho xóa khi còn tham chiếu, kể cả từ phim đã xóa mềm.
- Mùa TV cần movieId, number, title. Tập TV cần seasonId, number, title và có thể thêm synopsis, airDate, durationSeconds, thumbnailId. Không đổi cha. Số từ 1 đến 100000. Phim lẻ tự tạo mùa 0 và tập 0, đồng bộ tên và thời lượng qua PATCH phim. Publish tập TV thiếu nguồn hợp lệ trả 409.
- Banner ví dụ `{"movieId":"demo-movie-0","title":"Phim trong tuần","position":0,"enabled":true,"activeFrom":"2026-12-01T00:00:00Z","activeTo":null}`. Tùy chọn description, assetId. Phải trỏ tới phim công khai. Ẩn hoặc xóa phim sẽ tắt banner liên quan.
- PATCH phải có trường hợp lệ. 400 cho input sai, asset sai loại hoặc quan hệ không hợp lệ, 401 thiếu xác thực, 403 thiếu quyền, 404 thiếu bản ghi hoặc cha, 409 trùng slug/số, trạng thái xung đột hoặc còn tham chiếu. Chỉ nhận ID asset công khai READY đúng loại, không nhận URL.

## Media và phát video

Base /api/v1 trừ đường dẫn bắt đầu /media. Upload dùng multipart/form-data, trường file duy nhất. Xem [giới hạn và cách chạy](MEDIA_LOCAL.md). Các route /admin yêu cầu Bearer ADMIN. Các route /users và /episodes yêu cầu Bearer của tài khoản đã xác minh.

| Phương thức và đường dẫn | Đầu vào và kết quả |
|---|---|
| POST /admin/media?kind=VIDEO&episodeId=:id | MP4, 201 id input và job gồm id, episodeId, inputId, state, attempts, progress 0–100, probe (duration, width, height, codec, audio), startedAt, finishedAt, errorCode. Cùng tập và checksum trả lại job |
| POST /admin/media?kind=:kind | POSTER, BACKDROP, PORTRAIT, THUMBNAIL, BANNER, TRAILER hoặc SUBTITLE. 201 id, kind, state |
| GET /admin/media | page, limit. Tài nguyên nội dung, sizeBytes chuỗi, references, không trả storageKey |
| DELETE /admin/media/:id | 200 id, 409 còn tham chiếu |
| GET /admin/media/metrics | jobs theo state, readySources gồm các variant, readyEpisodes kể cả nháp |
| GET /admin/jobs/:id, POST /admin/jobs/:id/{retry,cancel} | 200 trạng thái job. Hành động không hợp lệ trả 409 |
| GET /admin/episodes/:id/sources | Tập, thumbnailId, durationSeconds, sources, subtitles và jobs. Tự gắn nguồn qua job, cấm sửa thời lượng khi đã có nguồn. PATCH /admin/episodes/:id với thumbnailId để đổi ảnh |
| PUT /admin/episodes/:id/subtitles | `{"assetId":"id-vtt","language":"vi","label":"Tiếng Việt"}`, 200 track. Thay theo cặp language, label |
| DELETE /admin/episodes/:id/subtitles/:track | Gỡ liên kết theo ID track trong tập, 200 |
| POST, GET /users/me/avatar | 201 upload và gắn ảnh hoặc 200 tải ảnh PNG của mình. PUT vẫn chọn ảnh mẫu |
| DELETE /users/me/avatar/:id | 200 xóa avatar đã upload của mình, 404 nếu không sở hữu |
| GET /media/artwork/:id, /media/trailers/:id | Ảnh PNG hoặc MP4 công khai đang gắn với đối tượng hiển thị, còn lại 404 |
| POST /episodes/:id/playback | 200 episodeId, durationSeconds, expiresIn, sources, subtitles. Query preview=true chỉ cho Admin, mặc định false. Không có nguồn hợp lệ hoặc bị ẩn trả 404 |
| GET, HEAD /media/playback/:id/:file | Cookie moviex_play. video.mp4, master.m3u8, :height.m3u8, :height-00000.ts hoặc :track.vtt. 401 khi thiếu/sai ticket hoặc phiên hết hiệu lực. 404 nếu file ngoài danh sách hoặc mất quyền công khai |
| POST /media/playback/:id/view | Cookie cùng Origin hợp lệ, không body. 200 `{"counted":true}` hoặc false nếu đã tính trong cùng cửa sổ. 403 preview hoặc Origin sai, 409 chưa đủ thời gian |

Ví dụ một phần tử sources là `{"type":"HLS_MASTER","height":null,"bitrate":null,"url":"/media/playback/demo-movie-0-episode-0/master.m3u8"}`. MP4 và HLS_VARIANT có height thực, bitrate variant tính bằng bit/s. Phụ đề trả language, label và url. Không nhúng ticket trong JSON hoặc URL. Cấp lại playback trước 900 giây để gia hạn cookie HttpOnly SameSite=Strict theo đường dẫn tập. Phiên đăng nhập được kiểm tra lại cho từng file sau refresh, khóa và revoke. Cache-Control private, no-store.

MP4 hỗ trợ một Range bytes gồm đầu-cuối, đầu- hoặc -đuôi. 206 kèm Content-Range, Content-Length và Accept-Ranges. Sai hoặc nhiều khoảng trả 416 với `bytes */size`. HEAD không body. Kiểu HLS application/vnd.apple.mpegurl, segment video/mp2t và phụ đề text/vtt. Upload sai trả 400, quá lớn 413, thiếu executable hoặc dung lượng khi tiếp nhận trả 503. Lỗi xử lý nền xem state và errorCode.

## Quy ước chung

ID trả về dưới dạng chuỗi, kể cả khóa số lớn. Thời điểm UTC ISO 8601 kết thúc Z, ngày lịch YYYY-MM-DD. Hiển thị Asia/Ho_Chi_Minh. Khoảng thống kê [from,to).
Danh sách phân trang nhận page nguyên ≥1 (mặc định 1), limit 1–100 (mặc định 20). Vượt giới hạn trả 400. Kết quả `{items,page,limit,total,totalPages}`, trang trống có items = []. Thứ tự mặc định theo từng tài nguyên như mô tả ở trên.

## Dự kiến · chưa mở endpoint

Các nhóm dưới đây mô tả hợp đồng sơ bộ. CRUD gồm GET danh sách/chi tiết, POST tạo, PATCH và DELETE theo ID. Đường dẫn bắt đầu /media nằm ngoài base.

| Bước | Quyền | Phương thức và tài nguyên |
|---|---|---|
| 06 | User | GET /me/{bookmarks,history,recommendations}, PUT/DELETE /me/bookmarks/:movieId, PUT/DELETE /me/history/:episodeId, DELETE /me/history |
| 06 | User | PUT/DELETE /movies/:id/rating, GET/POST /movies/:id/comments, PATCH/DELETE /comments/:id, POST /reports |
| 07 | User | GET /me/notifications, PATCH /me/notifications/:id, POST /me/notifications/read-all, DELETE /me/notifications/:id, PATCH /me/preferences |
| 07 | Admin | GET/PATCH /admin/{users,comments,ratings,reports} theo danh sách/ID, POST /admin/users/:id/revoke, CRUD /admin/notifications, POST /admin/notifications/:id/{send,schedule,cancel} |
| 08 | Admin | GET /admin/{dashboard,audit-logs,settings}, PATCH /admin/settings |
| 08 | Public | GET /settings/public |
