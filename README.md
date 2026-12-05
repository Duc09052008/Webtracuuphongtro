# Nexus — Tìm phòng trọ xác thực & Kết nối Zalo (Biên Hòa – Vĩnh Cửu)

Ứng dụng web tra cứu phòng trọ xác thực theo khu vực trường học & KCN, dự toán tổng chi phí hàng tháng minh bạch và kết nối Zalo 1 chạm.

## Chế độ chạy

### 1. Chạy miễn phí trên GitHub Pages (Static Demo Host)
Website tự động chạy bằng bộ dữ liệu mẫu đồng bộ trên trình duyệt (`localStorage`) khi deploy lên GitHub Pages — đầy đủ mọi chức năng lọc phòng, tính chi phí, lưu tin, đăng nhập 3 vai trò, bật/tắt trạng thái 1 chạm và kiểm duyệt Admin.

Cách bật GitHub Pages:
1. Push toàn bộ thư mục này lên GitHub repo nhánh `main`.
2. Vào **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy-pages.yml` sẽ tự build và xuất bản trang web miễn phí tại `https://<username>.github.io/<repo>/`.

### 2. Chạy đầy đủ với SQL Server tại máy (Local Full-Stack)
1. Chạy script SQL `database/schema_and_seed.sql` trên SQL Server local (`.`) để tạo database `NexusPhongTroDB`.
2. Chạy `start-nexus.ps1` (hoặc `dotnet run --urls http://localhost:5175` trong thư mục `server`).
3. Mở `http://localhost:5175`.
