# Grok Chat

Ứng dụng web thuần (HTML/CSS/JS, không cần build) trò chuyện với **xAI Grok API**, giao diện kiểu app di động Android/iOS, điều hướng **Stack Navigation** đẩy trang mượt từ phải sang trái.

## Tính năng chính
- **Tải model thật từ xAI API** (`/v1/language-models` + `/v1/models`), giữ đúng biến thể (`Non-Reasoning`, `Reasoning`, `Multi-Agent`) và lọc thông minh (**Rẻ nhất**, **Thông minh nhất**, **Nhanh**, **Ngữ cảnh dài**).
- **Cá nhân hóa & tiết kiệm token (TokenEngine v2):** nén bất đối xứng, khử trùng code lặp, RAG cục bộ trên lịch sử cũ (0 ₫), phát hiện đổi chủ đề, nén theo đợt tối ưu Prompt Caching.
- **Chỉnh nhanh số từ AI trả về:** `300` / `500` / `700` / `1000` từ (tùy chỉnh `100–2000 từ`), tự quy đổi `max_tokens` dư cho tiếng Việt để kết thúc trọn câu, hạn chế lặp.
- **Văn phong & yếu tố bắt buộc:** mẫu nhanh (*Kể chuyện*, *Súc tích*, *Chuyên nghiệp*), checklist bật/tắt/sửa/thêm/xóa tùy ý.
- **Gợi ý trò chuyện tiếp theo:** bấm 1 chạm gửi ngay (*Viết tiếp*, *Mở rộng*, *Ví dụ*, *Tóm tắt*...).
- **Thống kê sử dụng tiếng Việt:** chi phí ₫/$, token tiết kiệm, biểu đồ 7 ngày, theo model, xuất CSV.
- **Cập nhật version / phá cache chỉ 1 chỗ:** sửa duy nhất `APP_VERSION` trong `version.js`.

## Cấu trúc thư mục
```text
├── index.html
├── manifest.json
├── version.js          # Nguồn duy nhất quản lý phiên bản & cache
├── sw.js               # Service Worker đồng bộ theo version.js
├── assets/css/         # base.css, layout.css, navigation.css, stats.css
└── src/
    ├── main.js
    ├── core/           # storage.js, markdown.js, ui.js
    ├── services/       # models.js, tokens.js, api.js, followups.js
    └── features/       # chat.js, models-view.js, hub-view.js, stats-view.js
```

## Cách chạy
- Mở trực tiếp `index.html` hoặc chạy server tĩnh:
  ```bash
  python -m http.server 8765
  ```
- Mỗi lần cập nhật code, chỉ cần tăng `APP_VERSION` trong `version.js` (ví dụ `2.2.1` → `2.2.2`) để tự phá cache CSS/JS và Service Worker.
