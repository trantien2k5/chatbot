/* ==========================================================================
   src/services/followups.js — Zero-token smart Vietnamese follow-up chips
   ========================================================================== */
window.FollowUps = (function () {
  function generate(assistantMsg, prevUserMsg) {
    const text = String(assistantMsg?.content || "");
    const userText = String(prevUserMsg?.content || "");
    if (!text) return [];

    if (text.includes("```")) {
      return [
        { icon: "🔍", label: "Giải thích dễ hiểu", prompt: "Giải thích ngắn gọn đoạn code trên hoạt động thế nào." },
        { icon: "⚡", label: "Tối ưu gọn hơn", prompt: "Tối ưu đoạn code trên ngắn gọn và sạch hơn." },
        { icon: "🛡️", label: "Bắt lỗi biên", prompt: "Đoạn code trên có thể gặp lỗi nào và cách phòng tránh?" },
        { icon: "➕", label: "Mở rộng chi tiết", prompt: "Mở rộng thêm tính năng hữu ích cho đoạn code trên." },
      ];
    }

    if (/\|.*\|/.test(text) && /so sánh|khác|chọn|vs/i.test(text + " " + userText)) {
      return [
        { icon: "🎯", label: "Nên chọn cái nào?", prompt: "Tóm lại với nhu cầu phổ thông thì nên chọn phương án nào? Nêu ngắn gọn lý do." },
        { icon: "⚖️", label: "Ưu / nhược điểm", prompt: "Phân tích chi tiết hơn ưu và nhược điểm của từng phương án ở trên." },
        { icon: "⚡", label: "Tóm tắt 3 ý", prompt: "Tóm tắt lại thành 3 ý chính dễ nhớ nhất." },
      ];
    }

    if (/email|tin nhắn|thư|xin nghỉ|viết giúp|soạn/i.test(userText)) {
      return [
        { icon: "✂️", label: "Ngắn gọn hơn", prompt: "Viết lại ngắn gọn hơn khoảng một nửa nhưng vẫn giữ ý chính." },
        { icon: "👔", label: "Trang trọng hơn", prompt: "Viết lại giọng văn chuyên nghiệp và trang trọng hơn." },
        { icon: "😊", label: "Thân thiện hơn", prompt: "Viết lại giọng văn tự nhiên, gần gũi hơn." },
      ];
    }

    if (/^\s*\d+\./m.test(text) || /^\s*[-*•]\s+/m.test(text)) {
      return [
        { icon: "➡️", label: "Viết tiếp", prompt: "Viết tiếp mạch nội dung từ điểm dừng trên, không lặp lại ý đã viết." },
        { icon: "📖", label: "Mở rộng chi tiết", prompt: "Mở rộng chi tiết hơn các ý ở trên." },
        { icon: "💡", label: "Ví dụ thực tế", prompt: "Cho ví dụ thực tế cụ thể dễ hình dung." },
        { icon: "⚡", label: "Tóm tắt gọn", prompt: "Tóm tắt lại ngắn gọn ý chính." },
      ];
    }

    // Narrative / long prose reply (also handles truncated endings cleanly!)
    const seemsCutOff = text.length > 120 && !/[.!?…"”'\)]$/.test(text.trim());
    if (seemsCutOff) {
      return [
        { icon: "➡️", label: "Viết tiếp đoạn dở", prompt: "Tiếp tục viết trọn câu và phát triển tiếp từ đúng chỗ bị ngắt ở trên, không lặp lại." },
        { icon: "📖", label: "Mở rộng chi tiết", prompt: "Mở rộng chi tiết hơn đoạn trên, không lặp lại từ ngữ đã dùng." },
        { icon: "⚡", label: "Tóm tắt gọn", prompt: "Tóm tắt ngắn gọn ý chính." },
      ];
    }

    return [
      { icon: "➡️", label: "Viết tiếp", prompt: "Viết tiếp tự nhiên từ điểm dừng trên, không lặp lại ý cũ." },
      { icon: "📖", label: "Chi tiết hơn", prompt: "Mở rộng chi tiết hơn phần trên, tránh lặp ý." },
      { icon: "💡", label: "Cho ví dụ", prompt: "Cho ví dụ thực tế ngắn gọn dễ hiểu." },
      { icon: "⚡", label: "Tóm tắt ngắn", prompt: "Tóm tắt ngắn gọn lại ý chính." },
    ];
  }

  return { generate };
})();
