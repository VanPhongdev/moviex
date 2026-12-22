# Ma trận quyền

Đã triển khai health, tài khoản, hồ sơ, tùy chọn, phiên, danh mục, quản trị nội dung, media, tương tác và thông báo cá nhân. Backend cũng hỗ trợ quản trị tài khoản, kiểm duyệt, dashboard, cấu hình, audit và gửi thông báo theo lịch. Admin kế thừa quyền User, vẫn chịu điều kiện xác minh và sở hữu.

| Thao tác | Guest | User | Admin |
|---|---|---|---|
| GET /settings/public | Có | Có | Có |
| Health, Swagger local | Có | Có | Có |
| GET /test/admin chỉ trong test | 401 | 403 | 204 |
| Metadata đã publish, banner đang hoạt động | Có | Có | Có |
| Đăng ký, đăng nhập, khôi phục | Có | Qua luồng tài khoản | Qua luồng tài khoản |
| Demo chỉ định theo tập, nguồn và track | Vé demo, không ghi tiến độ | Vé phiên | Vé phiên |
| Phát phim, tập, phụ đề private | Không | Đã xác minh | Đã xác minh |
| Hồ sơ, phiên, lịch sử, bookmark, thông báo | Không | Của mình | Của mình |
| Xem điểm và bình luận công khai | Có | Có | Có |
| Chấm điểm, bình luận, trả lời, gửi và xem báo cáo | Không | Chỉ dữ liệu của mình | Như User |
| Gợi ý, xem tiếp, thống kê và hộp thông báo | Không | Chỉ dữ liệu của mình | Như User |
| Preview nháp, CRUD catalog, banner, credit, sắp tập, publish, restore | 401 | 403 | Có |
| Upload nội dung, quản lý job và phụ đề | 401 | 403 | Có |
| Ảnh đại diện tải lên | Không | Của mình | Của mình |
| Artwork và trailer đã liên kết công khai | Có | Có | Có |
| Preview video nháp | 401 | 403 | Có, preview=true |
| GET /admin/media/:id/preview | 401 | 403 | Ảnh nội dung READY, không gồm avatar |
| Khóa, đổi role, thu hồi phiên người khác | Không | Không | Có, giữ Admin hoạt động cuối |
| Moderation, xử lý report, gửi thông báo | Không | Không | Có audit |
| Dashboard, settings, audit | Không | Không | Có, loại secret |

Mặc định từ chối thao tác ngoài quyền. Guard kiểm tra trạng thái khóa và phiên, service kiểm tra quyền sở hữu từng bản ghi. Không cho đăng ký tự cấp Admin. Không hiển thị email trong comment, hash hay ghi chú nội bộ ở API public.
