import { z } from "zod";

/**
 * Cờ bật/tắt trong biến môi trường. Chỉ nhận `1` (bật) hoặc `0` (tắt).
 *
 * Một định dạng duy nhất cho mọi cờ: nhận cả `true`/`yes`/`on` là mời người đọc
 * đoán xem `TRUE` hay `enabled` có được tính không.
 *
 * ---
 * `Boolean("0") === true` — bẫy kinh điển của biến môi trường, vì mọi giá trị
 * đều là chuỗi. Ở đây so khớp tường minh và từ chối giá trị lạ thay vì đoán.
 */
export function featureFlag(defaultValue: boolean) {
  return z.preprocess(
    (value) => {
      if (value === undefined || value === "") return defaultValue;
      if (value === "1") return true;
      if (value === "0") return false;
      // Trả nguyên giá trị lạ để Zod báo lỗi kèm TÊN BIẾN — quan trọng hơn hẳn
      // một thông báo chung chung, vì file .env thường có hàng chục dòng.
      return value;
    },
    z.boolean({
      error: "chỉ nhận 1 (bật) hoặc 0 (tắt)",
    }),
  );
}
