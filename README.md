<p align="center">
  <img src="assets/icons/og-cover.png" alt="Grok Chat Banner" width="100%" />
</p>

<h1 align="center">Grok Chat — Web Chat AI Thuần Giao Diện App</h1>

<p align="center">
  <a href="https://trantien2k5.github.io/chatbot/">
    <img src="https://img.shields.io/badge/Mở_App_Live-GitHub_Pages-0ea5a0?style=for-the-badge&logo=github" alt="Live Demo" />
  </a>
  <a href="https://vercel.com/new/clone?repository-url=https://github.com/trantien2k5/chatbot">
    <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel" alt="Deploy to Vercel" />
  </a>
  <a href="https://app.netlify.com/start/deploy?repository=https://github.com/trantien2k5/chatbot">
    <img src="https://img.shields.io/badge/Deploy-Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white" alt="Deploy to Netlify" />
  </a>
</p>

<p align="center">
  <strong>HTML / CSS / JS thuần (0 build tool)</strong> · Giao diện <strong>Android / iOS Stack Navigation</strong> · <strong>PWA cài Offline & tự động cập nhật</strong> · Kết nối trực tiếp <strong>xAI Grok API</strong>.
</p>

---

## 🔗 Link truy cập & Deploy

| Nền tảng | Đường dẫn |
| :--- | :--- |
| 🌐 **Live (GitHub Pages)** | https://trantien2k5.github.io/chatbot/ |
| 📦 **Kho mã nguồn (GitHub)** | https://github.com/trantien2k5/chatbot |
| ⚡ **Deploy 1 chạm Vercel** | [Tạo bản Vercel riêng](https://vercel.com/new/clone?repository-url=https://github.com/trantien2k5/chatbot) |
| 🟦 **Deploy 1 chạm Netlify** | [Tạo bản Netlify riêng](https://app.netlify.com/start/deploy?repository=https://github.com/trantien2k5/chatbot) |

> **Bật GitHub Pages (1 lần duy nhất):** Vào **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `/ (root)` → Save**. Chờ ~30 giây là link https://trantien2k5.github.io/chatbot/ hoạt động!

---

## ✨ Tính năng nổi bật

- **Giao diện native Android / iOS:** Điều hướng **Stack Navigation** đẩy trang mới từ phải sang trái (`‹ Quay lại`), dark/light mode tự động, 4 màu nhấn, tối ưu `safe-area-inset` trên điện thoại tai thỏ / Dynamic Island.
- **Cài Offline (PWA) & Tự động cập nhật:** Cài thẳng ra màn hình chính Android/iOS, mở tức thì cả khi mất mạng. Khi có bản mới trên GitHub Pages, app **tự kiểm tra & cập nhật ngầm**.
- **Tải model thật trực tiếp từ xAI API:** Gộp `/v1/language-models` + `/v1/models` (giữ đúng biến thể `Non-Reasoning`, `Reasoning`, `Multi-Agent`, kèm giá API trực tiếp USD & ₫ và `aliases`).
- **Bộ lọc thông minh (không bao giờ trống):** `Tất cả` · `💚 Rẻ nhất` · `🧠 Thông minh nhất` · `⚡ Nhanh` · `📚 Ngữ cảnh dài`.
- **Cá nhân hóa & tiết kiệm token (`TokenEngine v2`):**
  - Nén bất đối xứng (giữ ý user, thu gọn câu trả lời AI cũ)
  - Khử trùng block code lặp
  - RAG cục bộ trên lịch sử cũ (0 ₫ phí API phụ)
  - Phát hiện đổi chủ đề tự tách ngữ cảnh cũ
  - Nén theo đợt (Block Compaction) tối ưu **Prompt Caching**
  - Lưu neo cuối câu trả lời gần nhất (`lastAnchor`) để AI tiếp nối mượt
- **Chỉnh nhanh số từ chính xác:** Chọn nhanh **`300` · `500` · `700` · `1000` từ** ngay trên ô nhập (hoặc kéo `100–2000` từ), tự quy đổi `max_tokens` dư cho tiếng Việt để kết thúc trọn câu, hạn chế lặp.
- **Văn phong & yếu tố bắt buộc:** 4 mẫu nhanh (*Kể chuyện*, *Súc tích*, *Chuyên nghiệp*, *Bỏ chọn*) + checklist bật/tắt/sửa tại chỗ/thêm/xóa tùy ý.
- **Gợi ý trò chuyện tiếp theo:** Chip bấm 1 chạm gửi ngay (*Viết tiếp đoạn dở*, *Mở rộng chi tiết*, *Cho ví dụ*, *Tóm tắt*...) không tốn token phụ.
- **Thống kê sử dụng tiếng Việt:** Chi phí ₫/$, token tiết kiệm, biểu đồ 7 ngày, phân bổ theo model, nhật ký chi tiết & xuất CSV.

---

## 📲 Cài như App trên điện thoại (Offline)

### Android (Chrome / Edge / Cốc Cốc)
1. Mở https://trantien2k5.github.io/chatbot/
2. Vào **Trung tâm → Cài ứng dụng về máy** (hoặc menu trình duyệt `⋮` → **Cài đặt ứng dụng / Thêm vào màn hình chính**).
3. Mở icon **Grok Chat** ngay từ màn hình chính — giao diện toàn màn hình, mở được cả khi offline.

### iOS (Safari)
1. Mở https://trantien2k5.github.io/chatbot/ bằng **Safari**.
2. Bấm nút **Chia sẻ** (`□↑`) → **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.

---

## 🔄 Cập nhật phiên bản & phá cache (chỉ sửa 1 chỗ!)

Mở **[version.js](version.js)** và sửa duy nhất 1 dòng:
```js
root.APP_VERSION = "2.3.1"; // tăng số phiên bản mỗi khi cập nhật code
```
Hệ thống sẽ tự động:
1. Gắn `?v=2.3.1` cho toàn bộ CSS & JS trong `index.html`.
2. Đổi cache Service Worker sang `grok-chat-v2.3.1` và **tự xóa mọi cache cũ**.
3. Báo cho các máy đang mở/cài PWA tự động tải bản mới nhất.

---

## 📁 Cấu trúc thư mục

```text
chatbot/
├── index.html                  # App shell + PWA meta tags + dynamic version loader
├── manifest.json               # Web App Manifest (icon, shortcuts, standalone)
├── version.js                  # ⭐ Nguồn duy nhất quản lý version & cache
├── sw.js                       # Service Worker (offline cache + auto-update)
├── assets/
│   ├── css/                    # base.css, layout.css, navigation.css, stats.css
│   └── icons/                  # SVG, PNG 32/180/192/512/maskable, og-cover.png
└── src/
    ├── main.js                 # Điều phối state, sự kiện, cài PWA & tự cập nhật
    ├── core/                   # storage.js, markdown.js, ui.js
    ├── services/               # models.js, tokens.js, api.js, followups.js
    └── features/               # chat.js, models-view.js, hub-view.js, stats-view.js
```

---

## 🔒 Quyền riêng tư
- **Grok API Key**, lịch sử chat, ghi nhớ cá nhân và thống kê **chỉ lưu cục bộ trong `localStorage`** trên trình duyệt của bạn.
- Bản **Sao lưu JSON** tự động loại bỏ API key trước khi tải xuống.
- Nếu trình duyệt báo lỗi **CORS** khi gọi thẳng `api.x.ai`, mở **Trung tâm → Kết nối Grok API → API Base URL** để điền URL proxy của riêng bạn.

## 💻 Chạy trên máy tính
```bash
python -m http.server 8765
# Mở http://localhost:8765
```
