# Hợp đồng HTTP MovieX

## Đã triển khai · 01–10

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
| POST /auth/bootstrap | O C | Không | 200 và xoay phiên như refresh khi hợp lệ, 204 không có phiên hợp lệ. Không dùng cho retry API. Giới hạn 30 lần/phút/IP |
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

Kiểm tra bàn giao bổ sung hai trường hợp lỗi. POST /admin/media?kind=SUBTITLE nhận WebVTT chỉ có số thứ tự cue nhưng thiếu thời gian trả 400 HTTP_400. GET /media/playback/:id/:file với ticket hợp lệ nhưng segment không tồn tại trả 404 HTTP_404. Cả hai chỉ trả lỗi chuẩn kèm requestId. Không thay đổi URL hoặc dữ liệu thành công.

Base /api/v1 trừ đường dẫn bắt đầu /media. Upload dùng multipart/form-data, trường file duy nhất. Xem [giới hạn và cách chạy](MEDIA_LOCAL.md). Các route /admin yêu cầu Bearer ADMIN. Các route /users và /episodes yêu cầu Bearer của tài khoản đã xác minh.

| Phương thức và đường dẫn | Đầu vào và kết quả |
|---|---|
| POST /admin/media?kind=VIDEO&episodeId=:id | MP4, 201 id input và job gồm id, episodeId, inputId, state, attempts, progress 0–100, probe (duration, width, height, codec, audio), startedAt, finishedAt, errorCode. Cùng tập và checksum trả lại job |
| POST /admin/media?kind=:kind | POSTER, BACKDROP, PORTRAIT, THUMBNAIL, BANNER, LOGO, FAVICON, TRAILER hoặc SUBTITLE. 201 id, kind, state |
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
| POST /episodes/:id/playback | 200 episodeId, movieSlug, durationSeconds, expiresIn, sources, subtitles. Query preview=true chỉ cho Admin, mặc định false. Không có nguồn hợp lệ hoặc bị ẩn trả 404 |
| GET, HEAD /media/playback/:id/:file | Cookie moviex_play. video.mp4, master.m3u8, :height.m3u8, :height-00000.ts hoặc :track.vtt. 401 khi thiếu/sai ticket hoặc phiên hết hiệu lực. 404 nếu file ngoài danh sách hoặc mất quyền công khai |
| POST /media/playback/:id/view | Cookie cùng Origin hợp lệ, không body. 200 `{"counted":true}` hoặc false nếu đã tính trong cùng cửa sổ. 403 preview hoặc Origin sai, 409 chưa đủ thời gian |

Ví dụ một phần tử sources là `{"type":"HLS_MASTER","height":null,"bitrate":null,"url":"/media/playback/demo-movie-0-episode-0/master.m3u8"}`. MP4 và HLS_VARIANT có height thực, bitrate variant tính bằng bit/s. Phụ đề trả language, label và url. Không nhúng ticket trong JSON hoặc URL. Cấp lại playback trước 900 giây để gia hạn cookie HttpOnly SameSite=Strict theo đường dẫn tập. Phiên đăng nhập được kiểm tra lại cho từng file sau refresh, khóa và revoke. Cache-Control private, no-store.

MP4 hỗ trợ một Range bytes gồm đầu-cuối, đầu- hoặc -đuôi. 206 kèm Content-Range, Content-Length và Accept-Ranges. Sai hoặc nhiều khoảng trả 416 với `bytes */size`. HEAD không body. Kiểu HLS application/vnd.apple.mpegurl, segment video/mp2t và phụ đề text/vtt. Upload sai trả 400, quá lớn 413, thiếu executable hoặc dung lượng khi tiếp nhận trả 503. Lỗi xử lý nền xem state và errorCode.

## Cá nhân hóa và tương tác

Base `/api/v1`. Hai GET công khai là danh sách điểm và bình luận của phim. Các route khác trong phần này dùng Bearer của User hoặc Admin đang hoạt động, đã xác minh. Server lấy chủ dữ liệu từ phiên. ID phim dùng trường id, không dùng slug. Danh sách nhận page và limit theo quy ước chung.

### Thư viện cá nhân

| Phương thức và đường dẫn | Kết quả |
|---|---|
| GET /users/me/bookmarks | Trang thẻ phim như /movies, hỗ trợ q, genre, country, year, kind, releaseStatus, quality, sort. Mặc định ngày lưu mới trước. sort chỉ định dùng latest, popular hoặc rating như catalog |
| GET, PUT, DELETE /users/me/bookmarks/:movieId | Trạng thái, thêm hoặc gỡ. Không cần body. 200 `{"bookmarked":true}` hoặc false. PUT lặp không đổi ngày lưu |
| GET /users/me/recommendations | Trang thẻ phim theo sở thích. Khi chưa có tín hiệu trả thứ tự /movies/trending |
| GET /users/me/stats | bookmarks, watchedEpisodes (tiến độ dương), ratings, comments của tài khoản trên nội dung đang hiển thị |
| GET /users/me/history | Lịch sử từng tập kèm revision ở cấp trang. q theo tên phim hoặc tên gốc, kind MOVIE hoặc TV_SERIES, status completed hoặc unfinished, sort recent (mặc định) hoặc oldest |
| GET /users/me/continue-watching | Mỗi phim tối đa một tập. Chọn tập vừa xem gần nhất rồi chỉ giữ tập có tiến độ dương và chưa hoàn thành. Không lấy lại tập cũ khi tập mới nhất đã xong |
| GET /users/me/history/:episodeId | Đọc mốc phát và revision hiện thời. Tập chưa xem có seconds=0, lastWatchedAt=null |
| PUT /users/me/history/:episodeId | Body chỉ gồm seconds nguyên từ 0 tới thời lượng và revision nguyên đã đọc. 200 trả tiến độ mới, 409 nếu revision cũ |
| DELETE /users/me/history/:episodeId, DELETE /users/me/history | Xóa một hoặc tất cả, 200 trả deleted và revision mới. Không thay đổi lượt xem |

Ví dụ Favorites dùng `GET /users/me/bookmarks?kind=TV_SERIES&sort=rating&limit=8`. Phim ẩn hoặc xóa mềm vẫn giữ bookmark, không hiện trong danh sách, GET trạng thái và PUT trả 404. Vẫn cho chủ tài khoản DELETE theo ID. History chỉ hiển thị tập và tổ tiên công khai, có nguồn MP4 READY hợp lệ. Trường mỗi hàng gồm movieId, title, slug, episodeId, seasonNumber, episodeNumber, lastWatchedAt, seconds, durationSeconds, percent, completed.

Ví dụ đọc `GET /users/me/history/demo-movie-1-episode-1` thấy revision 4, sau đó PUT cùng đường dẫn với `{"seconds":3,"revision":4}`. Ví dụ JSON phản hồi

```json
{
  "episodeId": "demo-movie-1-episode-1", "seconds": 3, "durationSeconds": 8,
  "percent": 37.5, "completed": false, "resumeSeconds": 3, "revision": 5,
  "lastWatchedAt": "2026-12-14T10:00:00.000Z"
}
```

Revision dùng chung cho lịch sử tài khoản, kể cả khi chuyển tập, đăng nhập từ thiết bị khác hoặc xóa. Lưu tuần tự, bỏ phản hồi cũ. Gặp 409 thì đọc lại và đối chiếu trước khi quyết định tiếp tục, không tự phát lại bản lưu cũ. Từ 90% trở lên trả completed=true và resumeSeconds=0. Muốn xem lại từ đầu, PUT seconds=0 với revision mới nhất. Trình phát gửi mốc mỗi 15 giây khi phát, khi tạm dừng, tua xong và kết thúc. Khi chuyển tập hoặc rời bằng router, chờ xác nhận ghi hoặc quyết định bỏ mốc trước khi tiếp tục. Khi tab ẩn hoặc đóng, chỉ cố gắng gửi. Các mốc trùng được gộp theo giây và hàng ghi bị vô hiệu khi đổi phiên. PUT không tăng view. Chỉ gọi POST /media/playback/:id/view theo [quy tắc media](MEDIA_LOCAL.md).

### Phản hồi và báo cáo

| Phương thức và đường dẫn | Kết quả |
|---|---|
| GET /movies/:movieId/ratings | Công khai. Trang điểm kèm user.displayName, updatedAt và ratingAverage. total là số đánh giá chưa xóa |
| GET, PUT, DELETE /movies/:movieId/rating | PUT `{"score":9}`, số nguyên 1–10. 200 ví dụ `{"score":9,"ratingCount":2,"ratingAverage":8.5}`. Chưa chấm trả score null, chưa có điểm trả ratingAverage null |
| GET /movies/:movieId/comments | Công khai. Trang phẳng mới nhất trước gồm id, movieId, parentId, body, createdAt, updatedAt và user.displayName. Ẩn cả phản hồi của bình luận gốc bị ẩn hoặc xóa |
| GET /users/me/comments | Trang bình luận đang hiển thị do mình viết. Query tùy chọn ids gồm 1–100 ID cách nhau bằng dấu phẩy, chỉ trả phần thuộc tài khoản gọi. Web dùng để xác định quyền sửa/xóa trên từng trang |
| POST /movies/:movieId/comments | 201. Gửi `{"body":"Mình thích đoạn kết."}` hoặc thêm parentId của bình luận gốc cùng phim để trả lời một cấp |
| PATCH, DELETE /comments/:id | Chỉ chủ tài khoản. PATCH body văn bản trả 200, DELETE xóa mềm trả 204. Không sửa trạng thái kiểm duyệt |
| POST /reports | 201 với id báo cáo. Ví dụ `{"target":"movie","targetId":"demo-movie-0","type":"SUBTITLE","description":"Phụ đề chậm ở giây thứ ba."}` |
| GET /users/me/reports/:id | Chi tiết báo cáo của mình gồm id, movieId hoặc commentId, type, description, state và thời điểm. Không trả ghi chú hoặc người xử lý |

Chỉ dùng plain text sau trim, 1–1500 ký tự, không nhập dấu < hoặc >, ký tự định dạng vô hình, ký tự điều khiển ngoài tab và xuống dòng. Render dạng text, không dùng HTML. Bình luận mới và sửa bị chặn khi COMMENTS_ENABLED=false. Report nhận target movie hoặc comment, type PLAYBACK, SUBTITLE, METADATA, ABUSE, OTHER. Cùng chủ, đối tượng và loại đang PENDING hoặc PROCESSING trả 409 khi gửi lại.

### Hộp thông báo

| Phương thức và đường dẫn | Kết quả |
|---|---|
| GET /users/me/notifications | Trang thông báo đã giao, mới trước. Mỗi dòng có id, type, title, body, movie (id, slug hoặc null), deliveredAt và readAt |
| GET /users/me/notifications/unread-count | 200 ví dụ `{"unread":2}` |
| PATCH /users/me/notifications/:id/read | 200 notificationId, readAt. Giữ thời điểm đọc đầu tiên. ID không thuộc mình trả 404 |
| POST /users/me/notifications/read-all | 200 count số bản ghi vừa chuyển sang đã đọc |
| DELETE /users/me/notifications/:id | 204. Chỉ xóa bản giao của tài khoản hiện tại, không tiết lộ ID tài khoản khác |
| GET /users/me, PATCH /users/me/preferences | Đọc preferences từ hồ sơ, cập nhật riêng từng cờ, ví dụ `{"releases":true,"replies":false}` |

RELEASE dành cho người đã lưu phim và bật releases khi nội dung xuất hiện công khai. REPLY cho tác giả bình luận gốc bật replies, bỏ qua tự trả lời. Không gửi email. Thông báo gắn phim đang ẩn cũng bị ẩn khỏi danh sách và số chưa đọc.

### Lỗi và phạm vi cache

400 sai DTO, điểm, thời lượng hoặc cha. 401 thiếu phiên hoặc khóa. 404 không thấy, không thuộc mình hoặc bị ẩn. 409 xung đột dữ liệu hoặc tắt bình luận. 429 vượt giới hạn mỗi tài khoản theo từng route trong 60 giây, gồm thêm bookmark 40, lưu tiến độ 20, gửi báo cáo 8, tạo hoặc sửa comment và ghi hoặc xóa điểm 12.

Response có Cache-Control no-store. Web dùng cache RAM riêng theo userId, phiên, tài nguyên và query. Không dùng localStorage. Khi đổi tài khoản, logout hoặc refresh thất bại, hủy request cũ và xóa cache cá nhân trước khi render phiên sau. Sau thao tác ghi, làm mới các danh sách liên quan, thống kê và gợi ý. Khi chấm điểm, cập nhật cả chi tiết và danh sách công khai. Khi đọc hoặc xóa thông báo, làm mới số chưa đọc.

## Bổ sung tương thích · quyền demo và truy vấn theo lô

- Danh sách và chi tiết phim bổ sung demoPlayable. Phim bộ có ít nhất một tập được cấp quyền thì trường này đúng. Xét lại trên từng episode ở chi tiết và GET /seasons/:id/episodes. playable vẫn chỉ phản ánh nguồn kỹ thuật. Không cấp quyền bằng các cờ giao diện.
- POST /api/v1/episodes/:id/demo-playback không yêu cầu Bearer, yêu cầu Origin khớp WEB_ORIGIN, không nhận query preview. Trả 200 cùng cấu trúc playback, URL dưới /media/demo/:id/ và cookie HttpOnly moviex_demo. Sai query 400, thiếu quyền hoặc Origin sai 403, thiếu nguồn 404, hết chỗ cấp 409, quá 30 yêu cầu/IP/phút 429, bảo trì 503. Không trả checksum, định danh giấy phép hay mã vé.
- GET và HEAD /media/demo/:id/:file dùng vé demo, kiểm tra lại từng request. MP4 hỗ trợ 206/416, playlist master, variant, segment TS và VTT chỉ định. Vé thiếu/sai/hết hạn 401, quyền bị rút 403, nội dung ẩn hoặc tệp không hợp lệ 404. Không có thao tác view cho Guest. [Quy tắc chi tiết](MEDIA_LOCAL.md#guest-demo).
- POST /api/v1/users/me/bookmarks/status yêu cầu Bearer, body `{"movieIds":["demo-movie-0","demo-movie-0"]}`. Từ 1 đến 50 ID, mỗi ID 1–36 ký tự chữ số ASCII, gạch dưới hoặc gạch nối. Lỗi DTO 400. Ví dụ 200 `{"items":[{"movieId":"demo-movie-0","saved":false}]}`. Loại trùng, bỏ phim không hiển thị, không đảm bảo thứ tự, chỉ trạng thái tài khoản hiện tại. GET từng ID vẫn hoạt động.
- Danh sách Admin movies, seasons, episodes, genres, countries, people, banners nhận thêm q (tối đa 100), ids (tối đa 50 ID ngăn cách bằng dấu phẩy), filter (deleted/active, disabled cho banner, MOVIE/TV_SERIES/DRAFT/PUBLISHED cho phim, mùa, tập). Trang gồm total và totalPages sau lọc. Episode bổ sung previousId theo thứ tự trong mùa, kể cả ngoài trang. Kho media hỗ trợ q theo ID và kind trừ AVATAR. Tất cả giữ phân quyền Admin.
- Web /browse?feed=trending dùng GET /movies/trending như Top 10. Chuyển sort xóa feed. Popular vẫn đếm toàn kỳ. Sắp hòa điểm theo publishedAt và id giảm dần.

## Web Guest/User

Các đường dẫn web cùng origin đi qua Vite. /, /movies, /series, /search, /browse và /movie/:slug dùng catalog công khai. /register, /login, /forgot-password, /resend-verification, /verify-email và /reset-password dùng auth. /watch/:episodeId chấp nhận vé demo Guest riêng hoặc phiên hợp lệ. /profile, /history, /my-list và /notifications yêu cầu phiên. /terms và /privacy đọc /settings/public. /health trên web kiểm tra GET /api/v1/health. Đường dẫn khác có màn hình 404.

Ví dụ /browse?genre=demo-genre-2&sort=rating&page=1 lấy trang 18 phim từ /movies. /search dùng gợi ý sau 300 ms và gửi truy vấn đầy đủ khi xác nhận. /movies và /series cố định kind. Đăng nhập nhận next là đường dẫn nội bộ. Web gửi Bearer khi gọi API cá nhân, dùng cookie cùng origin cho refresh và phát media. GET avatar tải qua Bearer rồi tạo URL blob tạm. 401 trên request cá nhân được thử lại tối đa một lần sau refresh, ngoại trừ sai mật khẩu hiện tại. 403 hiện thông báo. 409 khi lưu lịch sử dừng hàng đợi của tập và yêu cầu tải lại.

## Quy ước chung

ID trả về dưới dạng chuỗi, kể cả khóa số lớn. Thời điểm UTC ISO 8601 kết thúc Z, ngày lịch YYYY-MM-DD. Hiển thị Asia/Ho_Chi_Minh. Khoảng thống kê [from,to).
Danh sách phân trang nhận page nguyên ≥1 (mặc định 1), limit 1–100 (mặc định 20). Vượt giới hạn trả 400. Kết quả `{items,page,limit,total,totalPages}`, trang trống có items = []. Thứ tự mặc định theo từng tài nguyên như mô tả ở trên.

## Web quản trị

Các route React /admin và /admin/* sử dụng phiên hiện tại và kiểm tra lại GET /users/me. Mọi API quản trị yêu cầu Bearer ADMIN. Web đọc các trang danh mục bằng limit=100, lọc theo tên, mã, slug, trạng thái hoặc loại và hiển thị 12 dòng mỗi trang. Tài khoản, kiểm duyệt, thông báo, job, kho tệp và nhật ký dùng phân trang máy chủ. Bảng xếp hạng dùng chung page và limit=5. Các mốc [from,to) trên dashboard tính từ 00:00 UTC. Bộ lọc audit và thời điểm đặt lịch chuyển từ GMT+7 sang UTC.

- GET /api/v1/admin/people/:id bổ sung credits, mỗi phần tử gồm role, characterName và movie với id, title. Bao gồm phân công phim nháp để Admin quản lý liên kết.
- GET /api/v1/admin/media/:id/preview trả 200 image/png với Cache-Control private, no-store cho ảnh nội dung READY có isPublic, kể cả khi chưa gắn. Loại trừ avatar, video, phụ đề, tệp đã xóa và tệp ngoài danh sách loại ảnh. Trả 401/403 khi thiếu quyền, 404 khi ảnh không phù hợp. Web dùng Blob URL tạm, không đưa Bearer vào URL. Quyền truy cập /media/artwork/:id công khai giữ nguyên.
- Ví dụ tạo phim bộ dùng POST /api/v1/admin/movies với `{"kind":"TV_SERIES","title":"Đêm hè","slug":"dem-he","releaseYear":2026,"language":"vi","ageRating":"P","synopsis":"Hành trình mùa hè"}`. Tạo mùa và tập, dùng POST /api/v1/admin/media?kind=VIDEO&episodeId=:id với trường file. GET /api/v1/admin/episodes/:id/sources phản ánh trạng thái job và từng nguồn. Phát thử qua POST /api/v1/episodes/:id/playback?preview=true.

## Quản trị nâng cao

Base /api/v1. Trừ GET /settings/public, các route dưới đây yêu cầu Bearer ADMIN còn hiệu lực. Guest 401, User 403, DTO sai 400, bản ghi thiếu 404, trùng hoặc chuyển trạng thái sai 409. Mọi danh sách dùng page, limit theo quy ước chung. Mặc định mới trước, cùng createdAt dùng id giảm dần. Không cache qua phiên. Swagger có ví dụ body và enum. Catalog, credits, banner, media và subtitle tiếp tục dùng các route ở trên. GET /admin/jobs bổ sung trang job theo createdAt, id giảm dần.

### Tài khoản và kiểm duyệt

| Route | Dữ liệu và hành vi |
|---|---|
| GET /admin/users, GET /admin/users/:id | q theo tên/email, role ADMIN hoặc USER, status ACTIVE, LOCKED hoặc DEACTIVATED cho danh sách. Trả id, displayName, email, role, state, verifiedAt, lockedAt, createdAt, updatedAt. Loại tài khoản đã xóa |
| PATCH /admin/users/:id/state | `{"state":"LOCKED"}`. ACTIVE sang LOCKED hoặc DEACTIVATED. LOCKED sang ACTIVE hoặc DEACTIVATED. DEACTIVATED chỉ về ACTIVE |
| PATCH /admin/users/:id/role | `{"role":"USER"}` hoặc ADMIN. Chỉ đổi trên tài khoản ACTIVE đã xác minh |
| POST /admin/users/:id/revoke | Thu hồi mọi phiên. Giống hai PATCH trên, trả tài khoản kèm revoked là số dòng phiên vừa thu hồi. Tự thao tác cũng phải giữ ít nhất một Admin hoạt động đã xác minh |
| GET /admin/comments, GET /admin/comments/:id | Danh sách nhận q theo nội dung, movieId, userId, status visible/hidden/deleted theo trạng thái riêng từng dòng. Trả nội dung và ID liên quan, parentId, hiddenAt, deletedAt, createdAt, updatedAt |
| PATCH, DELETE /admin/comments/:id | PATCH `{"hidden":true}` để ẩn hoặc false để hiện lại. DELETE xóa mềm. Public cũng ẩn phản hồi khi ẩn/xóa gốc |
| GET /admin/ratings | q theo tên phim, movieId, userId, status active/deleted. updatedAt giảm, userId và movieId tăng khi hòa |
| PATCH /admin/ratings/:movieId/:userId/remove | `{"reason":"SPAM"}`, nhận cả ABUSE hoặc MANIPULATION. Xóa mềm và ghi lý do vào audit. Người dùng vẫn được gửi điểm mới nếu tài khoản còn quyền |
| GET /admin/reports | target movie (mặc định) hoặc comment, type, state, assigneeId. Có description, reporterId, assigneeId, adminNote, createdAt và updatedAt |
| PATCH /admin/reports/:target/:id | target movie hoặc comment. Ví dụ `{"state":"PROCESSING","assigneeId":"id-admin","adminNote":"Đang kiểm tra"}`. Chỉ PENDING → PROCESSING → RESOLVED hoặc REJECTED. Có thể giữ PROCESSING để cập nhật phân công và ghi chú thuần 1–2000 ký tự. Mặc định giữ người phụ trách hoặc nhận xử lý nếu trống. Phải là Admin hoạt động. Chủ báo cáo chỉ thấy trạng thái và nội dung đã gửi qua /users/me/reports/:id |

### Thông báo quản trị

| Route | Dữ liệu và hành vi |
|---|---|
| POST /admin/notifications | 201 DRAFT. `{"key":"movie-news-001","title":"Phim mới","body":"Đã cập nhật danh mục","userIds":["id-user"]}`. key duy nhất 8–100 ký tự chữ số ASCII, gạch nối hoặc gạch dưới. Bỏ userIds để chọn ALL. SELECTED gồm 1–500 ID khác nhau. Trùng key trả 409 |
| GET /admin/notifications, GET /admin/notifications/:id | Chỉ BROADCAST. Danh sách lọc state. Trả id, audience, title, body, state, authorId, attempts, createdAt, updatedAt, scheduledAt, sentAt |
| PATCH /admin/notifications/:id | DRAFT cho sửa title (1–150) và/hoặc body (1–3000), văn bản thuần. Đổi đối tượng bằng hủy và tạo mới |
| POST /admin/notifications/:id/schedule | DRAFT sang SCHEDULED, `{"scheduledAt":"2030-01-01T00:00:00Z"}` phải ở tương lai |
| POST /admin/notifications/:id/cancel | DRAFT, SCHEDULED hoặc FAILED sang CANCELLED. Giữ lịch sử |
| POST /admin/notifications/:id/send hoặc /retry | send cho DRAFT, retry cho FAILED. Đọc state và delivered trong HTTP 200 để biết kết quả. SENT khi có ít nhất một bản giao. Không còn ai đủ điều kiện trả FAILED, delivered=0 |
| GET /admin/notifications/:id/deliveries | Trang theo userId tăng, gồm userId, state PENDING/DELIVERED/FAILED và deliveredAt. PENDING là đích dự kiến, luôn kiểm tra trạng thái thông báo cha trước |

Chỉ giao trong ứng dụng cho tài khoản hoạt động, đã xác minh và bật broadcasts (mặc định bật). Đích SELECTED không đủ điều kiện lúc gửi ghi FAILED, ALL chỉ lưu người đủ điều kiện. Hộp thư chỉ đọc SENT + DELIVERED. Nếu gửi thành công một phần, không tự gửi lại cho người từ chối. Lịch được kiểm tra mỗi 2 giây, tối đa 20 bản ghi đến hạn mỗi lượt. Lịch quá hạn tiếp tục khi API chạy lại.

### Cấu hình

GET và PATCH /admin/settings dùng object theo khóa. Gửi một hoặc nhiều khóa, thay nguyên VIDEO. Chỉ nhận SITE_NAME 1–100, CONTACT_EMAIL là email công khai, TERMS và PRIVACY là văn bản thuần 1–20000 ký tự, COMMENTS_ENABLED, MAINTENANCE là boolean, LOGO và FAVICON là ID ảnh READY công khai đúng loại hoặc null để gỡ. Ví dụ

```json
{"SITE_NAME":"MovieX","MAINTENANCE":false,"VIDEO":{"maxUploadMiB":512,"maxDurationSeconds":7200,"autoplayNext":false}}
```

Hai giới hạn nguyên 1–1024 MiB và 1–10800 giây chỉ áp dụng upload VIDEO mới. GET /settings/public trả các giá trị hiển thị hợp lệ và chỉ VIDEO.autoplayNext trong nhóm video. Client render text thuần. Bảo trì trả 503 trên catalog công khai, điểm/bình luận công khai, trailer và phát của User kể cả ticket cũ. Đường dẫn public vẫn là public khi gắn Bearer Admin. Admin dùng /admin và playback có xác thực. Artwork, settings public, health, auth, logout, hồ sơ và quản trị vẫn mở theo quyền.

### Dashboard và audit

GET /admin/dashboard?from=2026-12-01T00:00:00Z&to=2026-12-15T00:00:00Z&granularity=day&page=1&limit=10. UTC [from,to), ISO có Z, mặc định to là hiện tại, from trước to 30 ngày, tối đa 366 ngày. granularity day (mặc định), week bắt đầu thứ Hai hoặc month. charts.views và charts.registrations là mảng `{"bucket":"2026-12-01","count":2}` theo ngày đầu kỳ UTC tăng dần. Chỉ tính phần giao với khoảng truy vấn. Kỳ không có dữ liệu được lược bỏ và có giá trị 0.

- Trong kỳ theo createdAt, newUsers loại tài khoản đã xóa, views đếm MovieViewEvent đã chống trùng, ratings đếm điểm hiện chưa xóa, comments đếm dòng chưa xóa và chưa bị ẩn trực tiếp. Đếm cả hoạt động của phim sau này ngừng công khai. Cập nhật điểm giữ ngày tạo đầu tiên.
- topViews và topRatings dùng cùng page và limit, chỉ phim hiện công khai có ít nhất một view hoặc một điểm hợp lệ trong kỳ. Trả id, title, count và average cho điểm. Sắp giảm theo trung bình nếu có, rồi count giảm và id tăng.
- Ảnh chụp hiện tại gồm totalUsers (cả khóa và chưa xác minh), totalMovies, publishedMovies, episodes (kể cả nháp và feature, loại tập có cha bị xóa). Loại bản ghi đã xóa. pendingReports là tổng PENDING của hai loại. genres đếm phim công khai cho từng thể loại còn hiệu lực, phim nhiều thể loại tính một lần ở mỗi nhóm. recentAudit là 10 sự kiện mới nhất toàn hệ thống.
- GET /admin/audit-logs nhận cùng from/to, page/limit và bộ lọc chính xác actorId, action, targetType, targetId. Ví dụ `?action=user.role&targetType=User`. Trả id, actorId (null khi hệ thống chạy), action, targetType, targetId, result SUCCESS hoặc FAILED, createdAt và before/after với trường an toàn. Dòng cũ thiếu metadata đại diện giao dịch đã commit, diff rỗng. Không có API ghi, sửa hoặc xóa nhật ký.

## Dữ liệu cho thẻ phim và lịch sử

`ageRating` chấp nhận thêm `NR` (chưa phân loại), dùng cho bản demo chưa có thông tin phân loại tại Việt Nam.

Trên máy đã chạy `npm run demo:setup`, bốn phim lẻ và ba tập Caminandes dùng cùng hợp đồng `POST /api/v1/episodes/:id/demo-playback`. Catalog trả quyền demo từ trạng thái công khai, nguồn READY và bản cấp quyền local. Trình duyệt lấy URL phát từ API MovieX.

- Thẻ phim và chi tiết công khai bổ sung `trailerAvailable: boolean`. Giá trị true chỉ khi asset TRAILER công khai, READY và chưa xóa. Không suy quyền phát phim từ trailer. Chi tiết tiếp tục dùng trailerId.
- GET /api/v1/users/me/history nhận thêm movieId tùy chọn, 1–36 ký tự ASCII chữ, số, gạch ngang hoặc gạch dưới. Ví dụ `?movieId=demo-movie-1&limit=100`. Lọc cùng điều kiện chủ sở hữu trước phân trang. ID sai định dạng trả 400, ID không khớp cho danh sách trống. Giao diện dùng bản ghi mới nhất của phim, chỉ tiếp tục mốc khác 0 và chưa hoàn tất.
- Các phần tử history và continue-watching bổ sung posterId, backdropId dạng chuỗi hoặc null. Chỉ lấy asset công khai, đúng loại, READY và chưa xóa. Endpoint continue-watching vẫn chỉ nhận phân trang. Không thay đổi ticket phát hoặc định dạng ghi tiến độ.
