# Ma trận quyền

Chỉ hàng đầu đã triển khai. Các hàng sau là yêu cầu kiểm thử backend. Admin kế thừa quyền User, vẫn chịu điều kiện xác minh và sở hữu.

| Thao tác | Guest | User | Admin |
|---|---|---|---|
| Health, Swagger local | Có | Có | Có |
| Catalog đã publish, trailer hợp lệ | Có | Có | Có |
| Đăng ký, đăng nhập, khôi phục | Có | Qua luồng tài khoản | Qua luồng tài khoản |
| Phát phim, tập, phụ đề private | Không | Đã xác minh | Đã xác minh |
| Hồ sơ, phiên, lịch sử, bookmark, thông báo | Không | Của mình | Của mình |
| Rating, bình luận, reply, report | Không | Tạo và sửa nội dung của mình theo contract | Như User |
| Xem draft, CRUD catalog, banner, upload, publish | Không | Không | Có |
| Khóa, đổi role, thu hồi phiên người khác | Không | Không | Có, giữ Admin hoạt động cuối |
| Moderation, xử lý report, gửi thông báo | Không | Không | Có audit |
| Dashboard, settings, audit | Không | Không | Có, loại secret |

Mặc định từ chối thao tác ngoài quyền. Guard kiểm tra trạng thái khóa và phiên, service kiểm tra quyền sở hữu từng bản ghi. Không cho đăng ký tự cấp Admin. Không hiển thị email trong comment, hash hay ghi chú nội bộ ở API public.
