# Hướng dẫn quản trị MovieX

Đọc [thiết lập tài khoản Admin](../README.md#seed). Mở /admin trên đúng WEB_ORIGIN. Khách được chuyển tới đăng nhập. Người dùng thường nhận 403. Sau khi đổi quyền hoặc thu hồi phiên, đăng nhập lại.

Tại Dashboard, mở **Xem số liệu** để đọc bảng tương ứng với biểu đồ. Dùng Tab để đến vùng bảng rộng và phím mũi tên để cuộn. Trên màn hình nhỏ, mở Menu quản trị và dùng Escape để đóng. Chú ý nhãn **Chưa lưu** khi sửa phim hoặc cài đặt.

## Quy trình xuất bản

1. Trong /admin/genres và /admin/countries, thêm tên và slug duy nhất. Tại /admin/people, nhập quốc tịch, ngày sinh, tiểu sử và ảnh. Xem phim tham gia trong form sửa. Gỡ liên kết trước khi xóa danh mục.
2. /admin/movies → Thêm phim. Kiểm tra loại và slug trước khi lưu vì hai trường này cố định. Ngày phát hành phải khớp năm. Chọn thể loại, quốc gia, thêm từng phân công và vai diễn. Chỉ tải poster, backdrop và trailer có quyền. Lưu bản nháp rồi mở Xem / sửa để kiểm tra.
3. Phim lẻ dùng tập 0 có sẵn. Với phim bộ, tạo mùa tại /admin/seasons rồi tạo tập tại /admin/episodes. Chọn đúng cha ngay từ đầu. Dùng Lên trước để đổi thứ tự hai tập. Ảnh thu nhỏ được gắn trong form tập.
4. Từ tập vào Nguồn phát hoặc chọn tập tại /admin/media. Gửi MP4. Thanh tiến độ chỉ phản ánh dữ liệu gửi. Chờ trạng thái Sẵn sàng (READY), kiểm tra MP4, master và variant, phát thử. Nếu lỗi, kiểm tra dung lượng và [công cụ media](MEDIA_LOCAL.md). Hủy job đang đợi hoặc đang chạy khi cần. Chỉ thử lại job FAILED hoặc CANCELLED sau khi xử lý nguyên nhân. Tải WebVTT, nhập mã ngôn ngữ và nhãn rồi bấm Gắn phụ đề.
5. Công khai tập, mùa của phim bộ và phim. Công khai metadata phim riêng chưa bảo đảm có thể phát. Mở trang chi tiết bằng phiên User khác. Trong /admin/banners chọn phim công khai, gắn ảnh, đặt vị trí, khoảng GMT+7 và bật banner. Kiểm tra thời gian hiệu lực. Bỏ công khai phim sẽ tắt banner.
6. Xóa mềm rồi khôi phục đưa phim về nháp. Kiểm tra lại liên kết trước khi xuất bản. Xóa tệp hết tham chiếu tại kho media là thao tác riêng. Tệp đã tải nhưng chưa gắn do hủy form có thể được chọn lại.

Trang chủ lấy tối đa 6 banner có hiệu lực theo thứ tự API, kể cả khi phim chưa được đánh dấu nổi bật. Tab đang mở kiểm tra lại mỗi 60 giây. Tải lại trang để kiểm tra ngay sau khi sửa.

## Vận hành local

- /admin hiển thị chỉ số hiện tại và số liệu trong kỳ UTC. Ngày cuối không được tính. Một phim có thể xuất hiện ở nhiều nhóm thể loại. Top điểm cần ít nhất một điểm chưa xóa. Không có lượt xem thì biểu đồ hiển thị trạng thái trống.
- /admin/users lọc theo tên, email, vai trò và trạng thái. Xác minh đúng tài khoản trước khi khóa, đổi vai trò hoặc thu hồi phiên. Luôn giữ ít nhất một Admin hoạt động đã xác minh.
- /admin/comments ẩn, hiện lại hoặc xóa mềm. /admin/ratings gỡ điểm với lý do ghi audit. /admin/reports chia theo phim và bình luận. Nhận xử lý để chuyển PENDING sang PROCESSING, phân công Admin, ghi chú nội bộ, sau đó RESOLVED hoặc REJECTED.
- /admin/notifications tạo nháp. Ưu tiên tài khoản thử cụ thể. Tùy chọn tất cả sẽ gửi đến mọi tài khoản đủ điều kiện. Xác nhận đối tượng trước khi gửi ngay hoặc lên lịch GMT+7. Để API chạy và xem lịch sử giao. SENT có thể gồm cả người nhận thất bại. Hủy lịch trước khi gửi hoặc thử lại bản FAILED khi đã sửa nguyên nhân.
- /admin/settings quản lý nhận diện, liên hệ, chính sách, bình luận, giới hạn video và bảo trì. Giới hạn video áp dụng lần tải mới. Tắt bảo trì ngay tại đây. Nếu API không khởi động, xem mục khôi phục trong README.
- /admin/audit-logs chỉ đọc. Lọc theo ID tác nhân, hành động, loại, ID đối tượng hoặc thời gian. Nhật ký chỉ giữ trường an toàn. Dùng ID yêu cầu và thời điểm để điều tra lỗi, tránh chép token hoặc mật khẩu.
