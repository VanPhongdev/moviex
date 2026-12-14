# Đặc tả yêu cầu MovieX

[MOVIEX_SPEC](../MOVIEX_SPEC.md) là chuẩn chi tiết. Phạm vi gồm backend, giao diện Guest/User và Admin. [Ma trận đối chiếu](REQUIREMENTS_TRACEABILITY.md) liên kết các yêu cầu với mã nguồn, bằng chứng kiểm thử và giới hạn môi trường.

| ID | Nhu cầu | Điều kiện kiểm chứng |
|---|---|---|
| F01 | Lập trình viên chạy hai app từ root | Web báo trạng thái thật, có thử lại, OpenAPI khớp health, script kiểm tra chạy được |
| F02 | Dữ liệu quan hệ MySQL | Migration từ DB trống, seed lặp an toàn, FK và unique bảo vệ toàn vẹn |
| F03 | Tài khoản và phân quyền | Xác minh mail, reset một lần, rotation và thu hồi phiên, chặn tài khoản khóa |
| F04 | Khám phá và biên tập catalog | Tìm, lọc, phân trang ổn định, chi tiết và banner đúng lịch. Guest không thấy draft hoặc nguồn private |
| F05 | Xem phim và tập | User xác minh phát MP4/HLS, chọn chất lượng thực, phụ đề, điều khiển bàn phím. Kiểm tra quyền từng tài nguyên |
| F06 | Cá nhân hóa và cộng đồng | Resume đúng tập, chống ghi cũ, bookmark không trùng, view có chống đếm lặp, rating 1–10, bình luận và báo cáo đúng chủ, thông báo theo tùy chọn |
| F07 | Quản trị và thông báo | Phân phối không lặp, duyệt vi phạm có audit, giữ Admin cuối kể cả đồng thời |
| F08 | Thống kê và cấu hình | KPI đối chiếu DB thật, settings theo allowlist, bảo trì vẫn cho Admin truy cập |
| F09 | Không gian quản trị | Tách bố cục /admin, phản ánh quyền từ API, xác nhận thao tác, xem trước nháp và kiểm tra kết quả giao thông báo, xử lý media |

UI tiếng Việt, responsive, có focus, trạng thái tải/lỗi/trống và giảm chuyển động. Backend kiểm tra DTO, quyền, giới hạn tần suất và dữ liệu trả ra. Không lưu nghiệp vụ trong localStorage. Kiểm thử hồi quy mỗi bước theo [lộ trình](ROADMAP.md).

Chỉ dùng ảnh có quyền, seed 12–20 phim hư cấu và clip tự tạo hoặc được phép, phân biệt fixture với dữ liệu thật. Không thanh toán, thuê bao, DRM thương mại hay triển khai máy chủ.
