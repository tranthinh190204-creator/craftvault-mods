# CraftVault — Kho Mod Minecraft Việt Nam

Trang web chủ đề mod Minecraft viết bằng **HTML, CSS và JavaScript thuần**, cho phép **upload file mod thật**, lưu trữ và **tải về trực tiếp trên trình duyệt** bằng **IndexedDB** — không cần backend Node.js hay .NET.

## Chạy thử trên máy

Nhấp đúp mở tệp **`index.html`** bằng trình duyệt (Chrome, Edge, Firefox, Brave...).

---

## Đưa lên mạng miễn phí bằng GitHub Pages (`.github.io`)

### Bước 1: Tạo repository trên GitHub
1. Đăng nhập [GitHub](https://github.com) → bấm **`+`** → **New repository**.
2. Đặt tên repo (ví dụ: `craftvault-mods`), chọn **Public**.
3. Không tick thêm *README* hay *.gitignore*, rồi bấm **Create repository**.

### Bước 2: Đẩy code lên GitHub
Mở **PowerShell** / **Terminal** tại thư mục `minecraft-mods-hub` và chạy:

```bash
git init
git add .
git commit -m "Deploy CraftVault static site"
git branch -M main
git remote add origin https://github.com/<TEN_GITHUB>/craftvault-mods.git
git push -u origin main
```

> **Mẹo (không dùng lệnh Git):** Trên trang repo mới tạo, bấm **uploading an existing file**, kéo thả toàn bộ tệp (`index.html`, `styles.css`, `app.js`, `seed.js`, `README.md`, `.gitignore`, `.nojekyll`) cùng thư mục **`public/`** vào rồi bấm **Commit changes**.

### Bước 3: Bật GitHub Pages
1. Vào repo → **Settings** → chọn **Pages** ở menu bên trái.
2. Tại mục **Build and deployment**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` / `/ (root)` → bấm **Save**.
3. Đợi 1–2 phút, truy cập trang web tại:
   ```text
   https://<TEN_GITHUB>.github.io/craftvault-mods/
   ```

---

## Hoặc dùng Cloudflare Pages (`.pages.dev`)

1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Chọn repo GitHub vừa tạo.
3. Cấu hình build:
   - **Framework preset**: `None`
   - **Build command**: *(để trống)*
   - **Build output directory**: `/` *(hoặc để trống)*
4. Bấm **Save and Deploy** → nhận tên miền miễn phí `https://<ten-du-an>.pages.dev`.

---

## Tính năng chính

- **Upload & tải về file mod thật**: Hỗ trợ `.jar`, `.zip`, `.mcaddon`, `.mcpack`, `.mrpack`, `.litemod` (tối đa **100 MB**), lưu trực tiếp trong **IndexedDB** của trình duyệt.
- **Tự tính mã SHA-256** bằng `Web Crypto API`.
- **Upload ảnh bìa (Cover)** kèm khung xem trước thẻ mod trực tiếp.
- **Quản lý nhiều phiên bản**, lọc theo loại tài nguyên, Mod Loader, phiên bản Minecraft, danh mục, thích, bình luận đánh giá và trang hướng dẫn cài đặt.

## Cấu trúc thư mục

```text
minecraft-mods-hub/
├── index.html           # Trang chính (đặt ở root để deploy trực tiếp)
├── styles.css           # Giao diện dark emerald responsive
├── app.js               # Logic upload, tải về, IndexedDB, bộ lọc
├── seed.js              # Dữ liệu 6 mod mẫu
├── .gitignore           # Bỏ qua file tạm không cần thiết
├── .nojekyll            # Tắt Jekyll khi chạy trên GitHub Pages
├── README.md            # Hướng dẫn chạy & deploy
└── public/
    └── covers/          # Ảnh bìa SVG pixel-art (đường dẫn ./public/covers/...)
```
