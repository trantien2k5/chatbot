/* ==========================================================================
   version.js — NGUỒN DUY NHẤT quản lý phiên bản & xóa cache (Single Source)
   Chỉ cần sửa APP_VERSION ở ĐÂY khi cập nhật code:
   - Tự gắn ?v=APP_VERSION cho toàn bộ CSS & JS trong index.html
   - Tự cập nhật tên cache & kích hoạt tự động cập nhật trên Service Worker (sw.js)
   - Tự hiển thị phiên bản ở màn hình Trung tâm
   ========================================================================== */
(function (root) {
  root.APP_VERSION = "2.4.0";
  root.APP_NAME = "Grok Chat";
})(typeof self !== "undefined" ? self : window);
