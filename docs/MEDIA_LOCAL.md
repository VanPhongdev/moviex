# Media local MovieX

## Chuẩn bị

Chỉ dùng clip có quyền hoặc mẫu do FFmpeg tạo. Các lệnh chạy từ thư mục gốc sau khi cấu hình MySQL và hai tệp env theo [README](../README.md). Máy cần Node theo package.json, MySQL 8.x, FFmpeg và FFprobe có libx264, AAC, HLS, PNG, MJPEG và lavfi.

- Windows PowerShell có thể tải bản Essentials từ [Gyan](https://www.gyan.dev/ffmpeg/builds/), so sánh SHA-256 của ZIP bằng `Get-FileHash .\ffmpeg-release-essentials.zip` với checksum nhà phát hành. Giải nén hai tệp trong bin vào `storage/tools/`. Kiểm tra bằng `.\storage\tools\ffmpeg.exe -version` và `.\storage\tools\ffprobe.exe -version`.
- macOS có thể dùng `brew install ffmpeg`. Ubuntu hoặc Debian dùng `sudo apt install ffmpeg`. Kiểm tra `ffmpeg -version`, `ffprobe -version` và `ffmpeg -encoders`.
- Ưu tiên FFMPEG_PATH và FFPROBE_PATH trong apps/api/.env và .env.test (đường dẫn tuyệt đối đến executable, không kèm cờ). Nếu bỏ trống hãy xóa hoặc comment dòng. Kế tiếp là storage/tools, cuối cùng là PATH. Khởi động lại API nếu đổi cấu hình.
- Cần quyền ghi dưới storage và dung lượng trống cho cả bản gốc, MP4 mới và tất cả mức HLS. Upload nội dung kiểm tra trước 1 GiB cộng dự phòng 256 MiB. Bước chuyển mã kiểm tra thêm 3 MiB mỗi giây video cộng 256 MiB. Đây là ước tính, không phải hạn ngạch đĩa.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run media:sample
npm run test:media
npm run dev
```

Seed thông thường không tạo nguồn. Lệnh media:sample chỉ dùng moviex_dev, không cần mật khẩu Admin. Lệnh tạo hai clip testsrc2 640×360, 24 fps, 8 giây với âm 440 Hz, track vi và HLS 360p, 240p, 144p. Script xử lý trực tiếp job của hai tập seed bằng cùng dịch vụ upload và worker, sau đó công khai mùa và tập. Chạy lại kiểm tra tệp và dùng lại job. Không thay thế video đã upload qua tài khoản. Nếu có nội dung tùy chỉnh, hãy kiểm tra bằng API Admin.

| Phim seed | ID tập dùng cho playback |
|---|---|
| Ga cuối trên mây | demo-movie-0-episode-0 |
| Mùa gió ngược | demo-movie-1-episode-1 |

Kiểm tra chi tiết tại [phim lẻ](http://127.0.0.1:3000/api/v1/movies/demo-movie-0) và [phim bộ](http://127.0.0.1:3000/api/v1/movies/demo-movie-1). Trường playable chỉ báo đã có nguồn công khai thông tin và đủ điều kiện cấp ticket cho người có quyền. Nếu tệp trên đĩa bị mất, API phát có thể trả 404.

## Upload và biên tập

Dùng Bearer của Admin đã xác minh trong [Swagger](http://127.0.0.1:3000/api/docs) hoặc client cùng origin. Xem [contract](API_CONTRACT.md#media-và-phát-video). Mỗi multipart chỉ gửi một phần tên file. Tham số kind và episodeId đặt trong query. Không gửi URL, tên chứa đường dẫn, trường bổ sung hoặc dữ liệu nhị phân trong JSON.

| kind | Định dạng và dung lượng tối đa | Ánh xạ |
|---|---|---|
| POSTER, BACKDROP, PORTRAIT, BANNER, THUMBNAIL | PNG hoặc JPEG 8 MiB, tối đa 4096² pixel, lưu lại PNG | PATCH tương ứng posterId, backdropId, imageId, assetId, thumbnailId |
| LOGO, FAVICON | PNG hoặc JPEG 2 MiB, chuyển thành PNG | PATCH /admin/settings theo khóa cùng tên. Chỉ phục vụ ảnh đang gắn |
| AVATAR | PNG hoặc JPEG 2 MiB, tối đa 1024² pixel | POST riêng /users/me/avatar tự gắn cho chủ tài khoản |
| TRAILER | video/mp4 .mp4 100 MiB, tối đa 600 giây | Chuyển đồng bộ H.264/AAC, PATCH trailerId |
| VIDEO | video/mp4 .mp4 1024 MiB, 144–2160 pixel chiều cao, 144–4096 chiều rộng, tối đa 3 giờ | episodeId bắt buộc, tự gắn khi job thành công. VIDEO trong settings có thể hạ giới hạn dung lượng và thời lượng cho upload mới |
| SUBTITLE | text/vtt .vtt UTF-8 1 MiB | PUT liên kết theo language và label |

Giới hạn áp dụng cả cho ảnh và trailer sau chuẩn hóa. Ảnh cần MIME image/png hoặc image/jpeg cùng đuôi .png, .jpg hoặc .jpeg tương ứng. VTT chỉ hỗ trợ đoạn văn bản thuần, mốc tăng dần, ID số tùy chọn. Không dùng thẻ, ký tự <, >, &, STYLE, REGION hoặc cue settings.

```text
WEBVTT

00:00:00.000 --> 00:00:02.000
Chào mừng đến MovieX
```

1. Lấy ID tập qua GET /admin/movies/:id/preview. Phim lẻ dùng tập 0 của mùa 0.
2. POST /admin/media?kind=VIDEO&episodeId=... với tệp MP4. Kiểm tra job.id rồi GET /admin/jobs/:id. File trùng SHA-256 trên cùng tập trả lại job gốc, kể cả khi đã có phiên bản sau. Khi thay video, đối chiếu nguồn hiện hành qua GET /admin/episodes/:id/sources. Không có chức năng khôi phục phiên bản cũ tự động.
3. Worker local kiểm tra MySQL mỗi 2 giây, chạy một job mỗi tiến trình, cập nhật progress theo giai đoạn. Heartbeat 3 giây, job không gia hạn trong 120 giây được xét lại. Tối đa ba lần thử mỗi đợt, mỗi lệnh encode giới hạn 30 phút. Có thể POST /admin/jobs/:id/cancel khi đang chờ hoặc xử lý và POST /admin/jobs/:id/retry sau FAILED hay CANCELLED. Khi hủy, tiến trình con dừng ở lần kiểm tra tiếp theo. Lease cũ không được ghi đè kết quả.
4. Xem probe cho codec nguồn, kích thước, thời lượng và audio. MP4 xuất H.264 yuv420p, track âm thanh đầu tiên nếu có được mã hóa AAC stereo. Chưa hỗ trợ chọn nhiều audio. Các playlist VOD dùng segment TS tương đối khoảng 4 giây. Mức HLS cao nhất 1080p, không nâng độ phân giải. Chỉ gắn bộ nguồn mới trong transaction sau khi hoàn thành. Bản đang phát vẫn dùng bộ cũ đến khi chuyển nguồn, sau đó phải xin lại ticket.
5. Gắn phụ đề, thumbnail, rồi publish tập. Phim lẻ tự đồng bộ mùa kỹ thuật. TV cần publish cả mùa và phim để User xem. Có thể công khai metadata phim trước. Preview nháp cần ADMIN và preview=true. Không xuất bản tập khi thiếu nguồn READY.

## Phát và tính lượt xem

Web gọi POST /api/v1/episodes/:id/playback bằng Bearer qua Vite, sau đó đặt URL trả về vào video hoặc HLS.js. Giữ nguyên host, không trộn localhost với 127.0.0.1. Dùng credentials cùng origin. Không đưa token vào URL. HLS không mã hóa, không có endpoint khóa. Mọi tệp private qua controller kiểm tra cookie và DB. Không chia sẻ thư mục storage qua static server.

Ticket HttpOnly SameSite=Strict tồn tại trong RAM 15 phút, riêng theo tập, không có Secure trên HTTP local. Gọi lại playback trước hạn khoảng một phút, refresh Bearer trước nếu cần. Khi máy chủ khởi động lại cần cấp lại ticket. Khóa hoặc revoke chặn request tiếp theo. Một response đã mở có thể tiếp tục truyền, dữ liệu đã tải không thể thu hồi. Không có DRM.

Chỉ gửi POST /media/playback/:id/view khi trình phát thực sự chạy đủ min(30 giây, nửa thời lượng). Yêu cầu Origin trùng WEB_ORIGIN. Máy chủ kiểm tra thời gian kể từ khi bắt đầu truyền thành công segment hoặc MP4 (Range tối thiểu 16 KiB hoặc cả file nếu nhỏ hơn). Lần tải lại, cấp ticket, HEAD và playlist không tự tăng lượt xem. Mỗi family phiên, tập và cửa sổ UTC cố định 30 phút chỉ ghi một lần bằng khóa unique trên session đầu family. Đây là điều kiện kỹ thuật, không xác minh được người dùng thực sự nhìn màn hình. Preview không được tính.

## Lưu trữ và xử lý lỗi

- storage/media và storage/media-test tách biệt, nằm ngoài web root. incoming chứa multipart tạm. public và private dùng thư mục UUID. MySQL chỉ chứa metadata, quan hệ và khóa lưu trữ. Chỉ tài khoản hệ điều hành chạy MovieX nên có quyền ghi. Không dùng symlink hoặc junction.
- GET /admin/media hiển thị ID và references. DELETE /admin/media/:id chỉ khi hết tham chiếu. Kiểm tra ID kỹ vì thao tác xóa file thật. Khi thay nguồn, đầu ra cũ không còn tham chiếu có thể dọn theo ID. Input còn liên kết job được giữ để phục vụ lịch sử. Không xóa thủ công thư mục đang được DB tham chiếu.
- Khi lỗi FFmpeg, kiểm tra executable, codec, dung lượng, file gốc rồi retry. Không đưa stderr hoặc đường dẫn nội bộ vào API. Nếu tiến trình bị tắt đột ngột có thể còn tệp tạm hoặc thư mục chưa ghi DB. Dừng API và đối chiếu storageKey trong DB trước khi dọn thủ công các tệp không tham chiếu. Không có thao tác reset tự động.
- npm run test:media dùng moviex_test và Chrome cục bộ qua playwright-core. Đặt CHROME_PATH trong apps/api/.env.test nếu Chrome không ở đường dẫn mặc định Windows. Nếu thiếu Chrome, test trình duyệt được đánh dấu SKIP. Kiểm tra HLS.js bằng tệp npm local. Không cần tải phim hoặc kết nối dịch vụ stream.

Tham khảo [Nest upload](https://docs.nestjs.com/techniques/file-upload), [FFmpeg HLS](https://ffmpeg.org/ffmpeg-formats.html#hls-2) và [HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests).
