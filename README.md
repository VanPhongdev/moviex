<div align="center">

<img src="docs/assets/moviex-banner.png" alt="MovieX — ảnh nhận diện điện ảnh" width="100%">

# MOVIEX

**BEYOND THE SCREEN**

*Dự án website xem phim trực tuyến.*

![Trạng thái khởi tạo](https://img.shields.io/badge/Tr%E1%BA%A1ng%20th%C3%A1i-Kh%E1%BB%9Fi%20t%E1%BA%A1o-E50914?style=for-the-badge)

</div>

---

## 🎬 Giới thiệu

**MovieX** đang ở giai đoạn 01. Web React hiển thị trạng thái kết nối thật tới NestJS. Chưa có đăng nhập, catalog, phát phim hay kết nối dữ liệu.

## Chạy local

Dùng Node.js 22 LTS từ 22.19.0 trong nhánh 22 hoặc Node 24 từ 24.15.0 trong nhánh 24, npm 10 trở lên và Git. Đã kiểm tra trên Windows với Node 22.19.0 và npm 10.9.3. Chạy ở thư mục chứa package-lock.json. Không cần cài CLI global.

### Windows PowerShell

```powershell
npm.cmd ci
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
if (!(Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
npm.cmd run dev
```

### Linux và macOS

```sh
npm ci
test -e apps/api/.env || cp apps/api/.env.example apps/api/.env
test -e apps/web/.env || cp apps/web/.env.example apps/web/.env
npm run dev
```

Mở [MovieX](http://localhost:5173), [health](http://127.0.0.1:3000/api/v1/health) và [Swagger](http://127.0.0.1:3000/api/docs). Nest có thể sẵn sàng sau Vite vài giây. Nếu thấy lỗi, chờ Nest báo khởi động xong rồi nhấn **Thử lại**. Web kiểm tra lại mỗi 30 giây khi tab hoạt động. Dừng bằng Ctrl+C.

Muốn chạy riêng, mở hai terminal tại root và dùng `npm run dev:api` cùng `npm run dev:web`. Trên PowerShell có thể thay npm bằng npm.cmd cho mọi lệnh.

## Cấu hình

Các tệp .env là tùy chọn ở bước 01. npm workspaces chạy từng app từ thư mục của app đó.

| Tệp | Loader | Giá trị mặc định |
|---|---|---|
| apps/api/.env | Nest ConfigModule, kiểm tra Zod | PORT=3000, WEB_ORIGIN=http://localhost:5173 |
| apps/web/.env | Vite loadEnv trong vite.config.ts | WEB_PORT=5173, API_PORT=3000 |

Nếu cổng bận, đổi PORT cùng API_PORT và đổi WEB_PORT cùng cổng trong WEB_ORIGIN. Dùng đúng origin, không thêm dấu / cuối. Khởi động lại cả hai app. Vite chuyển /api và /media tới 127.0.0.1 trên API_PORT. Khi gặp lỗi, kiểm tra health trực tiếp rồi [health qua proxy](http://localhost:5173/api/v1/health).

Chỉ khai báo DATABASE_URL và secret xác thực trong env riêng của API khi bước tương ứng cần. Không đưa vào biến VITE_* hoặc Git.

## Kiểm tra từ root

```sh
npm run lint
npm run typecheck
npm run build
npm test
npm exec -- prisma validate --schema apps/api/prisma/schema.prisma
```

Build tạo apps/api/dist và apps/web/dist. Test dùng Jest + Supertest cho Nest và Vitest + Testing Library cho React. Prisma validate chỉ kiểm tra khai báo datasource.

## Chuẩn bị cho giai đoạn 02

Chờ nhánh 01 được merge. Chuẩn bị MySQL 8.x local, host, cổng và tài khoản riêng có quyền migration trong phạm vi DB dự án. Dự kiến dùng moviex_dev, moviex_test biệt lập và shadow database riêng cho Prisma Migrate nếu cần. Kiểm tra client bằng `mysql --version` nếu đã có trong PATH. Có thể dùng MySQL Workbench để xác nhận phiên bản server và quyền. Không gửi mật khẩu qua chat. Chưa có migration hoặc seed để chạy ở bước này.

[Trạng thái](docs/PHASE_STATUS.md) · [API](docs/API_CONTRACT.md) · [Quyết định](docs/DECISIONS.md) · [Yêu cầu](docs/SRS.md) · [Quyền](docs/ROLE_PERMISSION_MATRIX.md) · [Lộ trình](docs/ROADMAP.md) · [Kiến trúc](docs/ARCHITECTURE.puml)

<div align="center">

**MovieX — Beyond the screen.**

</div>
