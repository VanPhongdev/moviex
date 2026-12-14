# Hợp đồng HTTP MovieX

## Đã triển khai · 01–02

Base local `http://127.0.0.1:3000/api/v1`. Vite chuyển tiếp nguyên đường dẫn.
OpenAPI sinh từ controller và DTO tại [JSON](http://127.0.0.1:3000/api/docs-json), [Swagger UI](http://127.0.0.1:3000/api/docs). Đây là nguồn đối chiếu khi chạy.

| Phương thức | Đường dẫn tương đối | Quyền | HTTP 200 |
|---|---|---|---|
| GET | /health | Công khai | `{"status":"ok"}` xác nhận tiến trình trả lời HTTP, không kiểm tra DB hay media |
| GET | /health/ready | Công khai | `{"status":"ok"}` sau khi Prisma đọc được bảng SystemSetting, kể cả khi bảng trống |

Readiness trả HTTP 503 nếu MySQL hoặc bảng chưa sẵn sàng. Body gồm code `HTTP_503`, message `Lỗi máy chủ` và requestId. Không trả host, tên DB, URL, lỗi driver hay số bản ghi. Kiểm tra này không thay thế migrate status và kiểm tra drift. Web hiện hiển thị trạng thái HTTP từ /health.

### Kiểu dữ liệu

Schema nội bộ và enum xem [từ điển](DB_DICTIONARY.md). Chưa có endpoint nghiệp vụ. DTO tương lai chỉ chọn trường được phép, ID CUID hoặc chuỗi seed giữ nguyên kiểu string. BigInt như sizeBytes thành chuỗi thập phân, Decimal điểm và phần trăm thành JSON number trong phạm vi hữu hạn. Enum dùng chữ hoa như MOVIE, TV_SERIES, DRAFT, PUBLISHED. Không serialize trực tiếp Prisma model. Không trả hash, khóa storage, audit metadata nội bộ hoặc URL nguồn private. Episode thuộc Season, từ Season suy ra Movie. Mùa kỹ thuật 0 không hiện trong danh sách mùa.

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
| 03 | Guest / phiên | POST /auth/{register,verify-email,login,refresh,logout,logout-all,forgot-password,reset-password,change-password} |
| 03 | Chủ tài khoản | GET/PATCH /me, PUT /me/avatar, GET /me/sessions, DELETE /me/sessions/:id |
| 04 | Public | GET /movies, /movies/:slug, /movies/:slug/related, /movies/:slug/seasons, /seasons/:id/episodes, /search/suggest, /genres, /countries, /banners, /trending, /settings/public |
| 04 | Admin | CRUD /admin/{movies,seasons,episodes,genres,countries,people,banners}, POST /admin/movies/:id/{publish,unpublish,restore}, GET /admin/movies/:id/preview |
| 05 | Admin | POST /admin/media, GET /admin/jobs/:id, POST /admin/jobs/:id/cancel, PUT /admin/episodes/:id/{sources,subtitles,publish} |
| 05 | Public / đã xác minh | GET /media/artwork/:id và /media/trailers/:id công khai hợp lệ. POST /episodes/:id/playback, GET hoặc HEAD /media/playback/:id/* có quyền, MP4 Range 206/416, HLS và VTT |
| 06 | User | GET /me/{bookmarks,history,recommendations}, PUT/DELETE /me/bookmarks/:movieId, PUT/DELETE /me/history/:episodeId, DELETE /me/history, POST /episodes/:id/views |
| 06 | User | PUT/DELETE /movies/:id/rating, GET/POST /movies/:id/comments, PATCH/DELETE /comments/:id, POST /reports |
| 07 | User | GET /me/notifications, PATCH /me/notifications/:id, POST /me/notifications/read-all, DELETE /me/notifications/:id, PATCH /me/preferences |
| 07 | Admin | GET/PATCH /admin/{users,comments,ratings,reports} theo danh sách/ID, POST /admin/users/:id/revoke, CRUD /admin/notifications, POST /admin/notifications/:id/{send,schedule,cancel} |
| 08 | Admin | GET /admin/{dashboard,audit-logs,settings}, PATCH /admin/settings |
