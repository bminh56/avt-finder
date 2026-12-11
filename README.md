# Avatar Finder V2 — tất cả file ở thư mục gốc

Frontend GitHub Pages + API Cloudflare Workers. Không cần thư mục `assets/` hoặc `worker/`.

## Cấu trúc

- `index.html` — giao diện
- `style.css` — CSS
- `app.js` — JavaScript frontend
- `config.js` — URL Cloudflare Worker (cần sửa)
- `config.example.js` — file mẫu cấu hình
- `worker.js` — mã nguồn Cloudflare Worker
- `wrangler.toml` — cấu hình deploy Worker bằng Wrangler

## 1. Cấu hình frontend

Mở `config.js`, thay URL mẫu bằng URL Worker thật:

```js
window.AVATAR_FINDER_CONFIG = {
  apiBase: "https://avatar-finder-api.YOUR-SUBDOMAIN.workers.dev"
};
```

Không thêm dấu `/` ở cuối URL.

## 2. Deploy Cloudflare Worker bằng Dashboard

1. Vào https://dash.cloudflare.com/ → Workers & Pages.
2. Tạo Worker mới hoặc mở Worker hiện có.
3. Chọn Edit code.
4. Mở file `worker.js` ở thư mục gốc của dự án, sao chép toàn bộ nội dung.
5. Dán vào editor Cloudflare và nhấn Deploy.
6. Ghi lại URL Worker dạng `https://TEN-WORKER.TEN-SUBDOMAIN.workers.dev`.

### Cấu hình CORS

Trong Worker → Settings → Variables and Secrets, thêm Environment Variable:

- Name: `ALLOWED_ORIGINS`
- Value: `https://TEN-GITHUB.github.io`

Thay `TEN-GITHUB` bằng username GitHub. Nếu repo là project page, ví dụ `https://TEN-GITHUB.github.io/avatar-finder/`, origin vẫn chỉ là `https://TEN-GITHUB.github.io`.

Nếu thay đổi biến môi trường, lưu và deploy lại Worker.

## 3. Deploy GitHub Pages

1. Upload tất cả file ở thư mục gốc này trực tiếp vào branch `main` của repository.
2. Không tạo thư mục `assets` hoặc `worker`.
3. Vào Settings → Pages.
4. Chọn Deploy from a branch → branch `main` → folder `/(root)` → Save.
5. Đợi GitHub Pages hoàn tất deploy rồi mở website.

## 4. Deploy Worker bằng Wrangler (tùy chọn)

Nếu dùng máy tính có Node.js:

```powershell
npm install -g wrangler
npx wrangler login
npx wrangler deploy
```

Trước khi deploy, sửa `ALLOWED_ORIGINS` trong `wrangler.toml`. `main = "worker.js"` đã trỏ tới file Worker ở thư mục gốc.

## 5. Kiểm tra

Mở `https://TEN-WORKER.TEN-SUBDOMAIN.workers.dev/api/health`. Nếu hoạt động, API sẽ trả JSON có `ok: true`.

## Lưu ý

- Chỉ hỗ trợ Facebook và TikTok; không có Discord.
- Facebook/TikTok có thể chặn truy cập tự động, yêu cầu đăng nhập/CAPTCHA hoặc thay đổi cấu trúc HTML. Vì vậy không đảm bảo lấy được avatar của mọi profile.
- `config.js` chỉ chứa URL Worker công khai, không chứa token bí mật.
- Giữ `ALLOWED_ORIGINS` giới hạn đúng domain website của bạn.


## Bản sửa lỗi 2.1.0

- Worker đọc thẻ `meta` ổn định hơn, không phụ thuộc thứ tự `property` và `content`.
- Bổ sung một số định dạng JSON avatar thường gặp.
- TikTok thử endpoint oEmbed công khai trước khi phân tích HTML profile.
- Thông báo lỗi Facebook rõ hơn khi Facebook trả về trang đăng nhập/xác minh.

Lưu ý: Facebook thường chặn request từ máy chủ hoặc yêu cầu đăng nhập. Không có cách đảm bảo lấy avatar của mọi tài khoản Facebook công khai chỉ bằng GitHub Pages + Worker. Bản sửa này cải thiện khả năng đọc dữ liệu công khai, không vượt đăng nhập/CAPTCHA hay quyền riêng tư.
