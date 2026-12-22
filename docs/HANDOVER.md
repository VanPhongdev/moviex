# Bàn giao MovieX local

Cài từ [README](../README.md) với npm ci. Không chép .env hay storage giữa các máy khi thử clone sạch. Chạy npm run dev và mở /api/v1/health/ready qua Vite. Xác nhận HTTP 200 và status ok.

## Trình diễn

1. Từ trang chủ, dừng chuột trên poster, mở Xem nhanh, Esc, tìm theo tiêu đề và lọc phim bộ.
2. Dùng clip tự tạo theo [Media local](MEDIA_LOCAL.md). Kiểm tra Guest chỉ thấy Xem demo cho tập có quyền còn hiệu lực. Đối chiếu một tập hạn chế và phim chưa có nguồn.
3. Đăng ký bằng tài khoản thử và xác minh ở outbox local. Đăng nhập, lưu phim, phát, đổi tốc độ và phụ đề, dừng rồi mở lại từ lịch sử. Đổi tập nếu đã chuẩn bị tập kế có nguồn.
4. Dùng tài khoản Admin riêng để kiểm tra job, nguồn READY và trạng thái xuất bản. Không chiếu thông tin đăng nhập, thư, cookie hoặc URL chứa vé.

## Phục hồi

Chỉ dùng quy trình sau trên bản thử cô lập. Dừng API và chờ worker kết thúc trước khi chụp dữ liệu. Ghi phiên bản MySQL, commit, migration, số dòng từng bảng và SHA-256 từng file. Giữ bản sao được bảo vệ ngoài Git. Dump có thể chứa thông tin tài khoản. Không đưa vào báo cáo.

Với MySQL 8, chạy từ thư mục sao lưu riêng. Thay PORT_A và PORT_B bằng số cổng nguồn và đích khác nhau. Đích phải là instance mới với moviex_test trống và tài khoản chỉ có quyền trên schema này. Kiểm tra SELECT DATABASE(), @@port ở cả hai đầu. Dừng nếu sai tên, cổng hoặc đích đã có dữ liệu.

~~~sh
mysqldump -h 127.0.0.1 -P PORT_A -u moviex_tester -p --single-transaction --no-tablespaces --set-gtid-purged=OFF --result-file=snapshot.sql moviex_test
mysql -h 127.0.0.1 -P PORT_B -u moviex_tester -p moviex_test
~~~

Trong MySQL CLI đích chạy SOURCE snapshot.sql. Sao chép nguyên storage/media-test vào storage mới với Copy-Item -LiteralPath ./storage/media-test -Destination ../restore/storage/media-test -Recurse trên PowerShell hoặc cp -R ./storage/media-test ../restore/storage/ trên Linux/macOS. Tạo trước thư mục cha và kiểm tra đích chưa tồn tại. Đối với media local thông thường, thư mục tương ứng là storage/media. Không trộn hai môi trường.

So checksum với Get-FileHash hoặc shasum -a 256, số dòng, quan hệ, trạng thái job và migration. Dùng khóa mới, đăng nhập lại, kiểm tra danh mục, MP4 Range, HLS, VTT và từ chối truy cập trái quyền. Vé RAM mất khi khởi động lại API. Lấy vé mới theo đúng quyền, tiếp tục từ mốc đã lưu. Không dùng vé Guest thay cho phiên hết hạn.

## Giới hạn

Một API process, ổ đĩa bền và CPU/RAM đủ cho FFmpeg. Dự trù cả input, MP4, nhiều mức HLS và backup. 10 giờ xem ở 3 Mb/s cần khoảng 13,5 GB trước overhead (giờ × Mb/s × 0,45). Chưa đo tải lớn, bộ nhớ dài hạn hoặc INP thực địa. Nếu cân nhắc công khai, cần rà quyền theo lãnh thổ và hạn dùng, HTTPS, proxy, origin, cookie, CSP, quản lý khóa, SMTP, giới hạn job và request, giám sát, luân chuyển log, cập nhật, chi phí băng thông và diễn tập khôi phục bản sao ngoài máy.
