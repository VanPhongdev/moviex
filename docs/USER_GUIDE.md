# Hướng dẫn người xem MovieX

Mở địa chỉ WEB_ORIGIN do người thiết lập cung cấp, mặc định http://localhost:5173. Không chuyển qua lại giữa localhost và 127.0.0.1 trong cùng phiên.

## Khám phá

- Trang chủ có phim nổi bật, thịnh hành, mới cập nhật và hàng phim theo thể loại. Khi giảm chuyển động được bật, banner không tự chạy. Dùng Tab để chọn hàng phim và phím trái, phải để cuộn.
- Bấm ảnh poster để xem nhanh hoặc mở tên phim để xem chi tiết. Dừng chuột khoảng 260 ms hoặc nhấn Enter/Space trên poster để mở thẻ nổi. Bấm **Xem nhanh** để vào hộp thoại. Tab và Shift+Tab di chuyển giữa các thao tác, Esc trở lại thẻ. Khi dùng Back, ứng dụng tìm kệ và thẻ đã mở trong phiên hiện tại. Dùng Escape để đóng hộp thoại. Nút lưu cần tài khoản. Ảnh có chữ Minh họa là tài nguyên mẫu đi kèm.
- Khi màn hình hẹp, mở **Bộ lọc**, chỉnh điều kiện rồi **Áp dụng**. Hủy hoặc Esc để bỏ bản nháp. Mỗi điều kiện đã áp dụng có thể bỏ riêng. Mất mạng khi đang duyệt sẽ hiện cảnh báo. Giữ nguyên trang để tải lại khi kết nối trở về.
- Mở /search để tìm theo tên Việt, tên gốc, diễn viên hoặc đạo diễn. Chọn loại, năm, thể loại, quốc gia, trạng thái, chất lượng và cách sắp xếp trên trang duyệt. Sao chép URL để giữ bộ lọc.
- Trang /movie/:slug hiển thị thông tin, đoàn phim, tập và phim liên quan. Khách xem được trailer đã gắn hợp lệ. Nếu chưa có nguồn phát, quản trị viên cần bổ sung và công khai tập.

## Tài khoản

1. Đăng ký tại /register với email riêng, họ tên, mật khẩu tối thiểu 12 ký tự và tối đa 72 byte UTF-8.
2. Trên máy local, làm theo [hướng dẫn mở thư](../README.md#tài-khoản-và-thư-local). Mở liên kết rồi bấm Xác minh email. Dùng /resend-verification khi cần thư mới, chờ 60 giây giữa hai lần gửi.
3. Đăng nhập ở /login. Quên mật khẩu thì mở /forgot-password, dùng thư mới nhất trong 15 phút và nhập mật khẩu mới hai lần. Sau khi đổi mật khẩu, đăng nhập lại trên các thiết bị.
4. Trong /profile, thay tên, ảnh đại diện, tùy chọn thông báo, mật khẩu và thu hồi các phiên không còn dùng. Không chia sẻ thư, clipboard, file env hoặc ảnh có thông tin đăng nhập.

## Xem và tương tác

- Khách chỉ phát được tập có quyền **Xem demo**. Các tập khác cần đăng nhập. Nếu có lịch sử, chọn **Tiếp tục xem** để mở lại tập còn dang dở. Trên màn hình ngang thấp, chạm video để hiện thanh điều khiển. Cuộn xuống để xem danh sách tập hoặc quay lại chi tiết.
- Bấm Xem ngay hoặc chọn tập. /watch/:episodeId bắt đầu bằng MP4. Chọn Auto để dùng HLS khi trình duyệt hỗ trợ, hoặc chọn một mức có thật. Bật phụ đề từ điều khiển video khi có track. PiP phụ thuộc trình duyệt.
- Chọn vùng video bằng Tab hoặc chạm vùng trống để hiện điều khiển. Khi vùng phát có focus, dùng K hoặc Space để phát/dừng, ← và → để tua 10 giây, ↑ và ↓ để đổi âm lượng 5%, M bật/tắt tiếng, F toàn màn hình và T chế độ rạp. Phím tắt không chiếm phím của ô nhập hoặc nút. Dùng Home/End trên thanh thời gian để đến đầu/cuối, Esc khi đang kéo để hủy. Chạm nhanh hai lần ở mép trái hoặc phải để tua.
- Tốc độ, phụ đề, chất lượng, âm lượng, chế độ rạp và tùy chọn chuyển tập chỉ giữ trong phiên xem hiện tại. Thiếu mức đã chọn thì thử Auto rồi MP4. Thiếu ngôn ngữ thì tắt phụ đề cho tập đó. Auto để trình duyệt hoặc HLS.js chọn chất lượng. Chế độ cửa sổ nổi và toàn màn hình tùy thiết bị.
- **Tự phát tập sau** mặc định tắt. Khi bật, hết tập sẽ đếm 5 giây nếu tập kế được phép phát. Chọn **Hủy**, nhấn Esc, tua lại hoặc ẩn tab để dừng đếm. Chọn **Xem ngay** để chuyển sớm. Nếu trình duyệt chặn tự phát, chọn **Phát**.
- Nếu lưu thất bại, chọn **Ở lại** và **Thử lưu** khi có mạng. **Rời và bỏ mốc** bỏ thay đổi chưa đồng bộ. Khi thiết bị khác đã ghi tiến độ mới, đối chiếu mốc hiển thị rồi chọn **Tải lại** nếu muốn dùng mốc máy chủ. Đóng hẳn tab có thể làm mất vài giây cuối.
- Tiến độ tự lưu khoảng 15 giây khi phát, lúc dừng, tua, kết thúc hoặc rời trang. Từ 90% trở lên, xem lại bắt đầu từ đầu. Nếu phiên khác vừa lưu, tải lại để lấy tiến độ mới. /history cho xóa từng tập hoặc toàn bộ, số lượt xem chung được giữ.
- Nút dấu cộng lưu vào /my-list. Chọn lại để gỡ. Mỗi tài khoản có một điểm 1–10 mỗi phim. Viết bình luận văn bản thuần, trả lời và sửa hoặc xóa nội dung của mình. Khi báo lỗi, ghi phim, tập và thời điểm gặp sự cố, tránh thông tin cá nhân.
- /notifications hiển thị thông báo đã giao. Đánh dấu đã đọc hoặc xóa chỉ ảnh hưởng hộp thư của bạn. Điều khoản và quyền riêng tư ở /terms và /privacy.
- Gặp lỗi phát, thử tải lại hoặc chuyển về MP4. Kiểm tra /health và liên hệ quản trị nếu vẫn lỗi. Khi đăng xuất, dữ liệu tài khoản trong bộ nhớ trình duyệt được xóa.
