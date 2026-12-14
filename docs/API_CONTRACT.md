# Hợp đồng HTTP MovieX

## Đã triển khai · 01–03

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

- Profile có id, email, displayName, role, verifiedAt, avatar (data URI hoặc null), preferences. Phiên có id ổn định theo family, current, createdAt của lần cấp hiện tại, expiresAt, lastUsedAt. Không gửi hash hoặc thông tin tài khoản khác.
- Email trim và viết thường, tối đa 254 ký tự. Tên trim, 1–80 ký tự. Mật khẩu tối thiểu 12 ký tự, tối đa 72 byte UTF-8, không toàn khoảng trắng hoặc chứa NUL. Token thư dạng base64url 43 ký tự. Xác minh trong 60 phút, reset trong 15 phút. Yêu cầu gửi lại trong 60 giây không tạo thư mới.
- Access có expiresIn 600 giây. Refresh chỉ ở cookie host-only HttpOnly SameSite=Strict, Path=/api/v1/auth, không Secure trên HTTP local, hạn tuyệt đối 30 ngày. Dùng cùng host qua Vite, credentials include. Mỗi refresh thay cookie và vô hiệu access cũ. Chỉ gửi một refresh tại một thời điểm, kể cả giữa các tab. Replay thu hồi toàn bộ family. Không lưu token trong localStorage.
- Thiếu hoặc sai Origin trên O trả 403. Các đường auth giới hạn 12 lần/phút/IP/route, refresh 30. Vượt ngưỡng trả 429. Không truyền token bằng query string. Dùng fragment trên web, POST token trong body. OpenAPI trên dev không có route kiểm thử Admin.

### Kiểu dữ liệu

Schema nội bộ và enum xem [từ điển](DB_DICTIONARY.md). DTO chỉ chọn trường được phép, ID CUID hoặc chuỗi seed giữ nguyên kiểu string. BigInt như sizeBytes thành chuỗi thập phân, Decimal điểm và phần trăm thành JSON number trong phạm vi hữu hạn. Enum dùng chữ hoa như MOVIE, TV_SERIES, DRAFT, PUBLISHED. Không serialize trực tiếp Prisma model. Không trả hash, khóa storage, audit metadata nội bộ hoặc URL nguồn private. Episode thuộc Season, từ Season suy ra Movie. Mùa kỹ thuật 0 không hiện trong danh sách mùa.

Mỗi request nhận `X-Request-Id` UUID do server cấp. Health dùng `Cache-Control: no-store`.
Thành công trả trực tiếp JSON DTO. Lỗi trả HTTP 4xx/5xx với `{"code":"HTTP_404","message":"Không tìm thấy tài nguyên","requestId":"<uuid>"}`.
Không phản chiếu input, stack hay token. Khi thêm DTO đầu vào, `details?` dự kiến là danh sách `{field,message}` an toàn cho form. Mã 400 cho input sai, 401 thiếu xác thực, 403 thiếu quyền, 404 không thấy hoặc cần ẩn, 409 xung đột, 429 vượt giới hạn, 500 lỗi nội bộ.

## Quy ước cho các giai đoạn sau

ID trả về dưới dạng chuỗi, kể cả khóa số lớn. Thời điểm UTC ISO 8601 kết thúc Z, ngày lịch YYYY-MM-DD. Hiển thị Asia/Ho_Chi_Minh. Khoảng thống kê [from,to).
Danh sách nhận page nguyên ≥1 (mặc định 1), limit 1–100 (mặc định 20). Vượt giới hạn trả 400. Kết quả `{items,page,limit,total,totalPages}`, trang trống có items = []. Sắp xếp theo trường cho phép, mặc định createdAt DESC rồi id DESC.

## Dự kiến · chưa mở endpoint

Các nhóm dưới đây mô tả hợp đồng sơ bộ. CRUD gồm GET danh sách/chi tiết, POST tạo, PATCH và DELETE theo ID. Đường dẫn bắt đầu /media nằm ngoài base.

| Bước | Quyền | Phương thức và tài nguyên |
|---|---|---|
| 04 | Public | GET /movies, /movies/:slug, /movies/:slug/related, /movies/:slug/seasons, /seasons/:id/episodes, /search/suggest, /genres, /countries, /banners, /trending, /settings/public |
| 04 | Admin | CRUD /admin/{movies,seasons,episodes,genres,countries,people,banners}, POST /admin/movies/:id/{publish,unpublish,restore}, GET /admin/movies/:id/preview |
| 05 | Admin | POST /admin/media, GET /admin/jobs/:id, POST /admin/jobs/:id/cancel, PUT /admin/episodes/:id/{sources,subtitles,publish} |
| 05 | Public / đã xác minh | GET /media/artwork/:id và /media/trailers/:id công khai hợp lệ. POST /episodes/:id/playback, GET hoặc HEAD /media/playback/:id/* có quyền, MP4 Range 206/416, HLS và VTT |
| 06 | User | GET /me/{bookmarks,history,recommendations}, PUT/DELETE /me/bookmarks/:movieId, PUT/DELETE /me/history/:episodeId, DELETE /me/history, POST /episodes/:id/views |
| 06 | User | PUT/DELETE /movies/:id/rating, GET/POST /movies/:id/comments, PATCH/DELETE /comments/:id, POST /reports |
| 07 | User | GET /me/notifications, PATCH /me/notifications/:id, POST /me/notifications/read-all, DELETE /me/notifications/:id, PATCH /me/preferences |
| 07 | Admin | GET/PATCH /admin/{users,comments,ratings,reports} theo danh sách/ID, POST /admin/users/:id/revoke, CRUD /admin/notifications, POST /admin/notifications/:id/{send,schedule,cancel} |
| 08 | Admin | GET /admin/{dashboard,audit-logs,settings}, PATCH /admin/settings |
