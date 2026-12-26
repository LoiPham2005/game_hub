/** Một thế cờ trong biên bản ván: bàn sau nước đi và những gì cần để diễn lại nước đó. */
export type BoardEntry = {
  board: string;
  /** Các quân vừa trượt; nhập thành có hai quân. Trống ở thế đầu ván. */
  slides: { from: number; to: number }[];
  /** Quân vừa bị ăn. */
  captured: string | null;
  /** Ô của vua (tướng) đang bị chiếu. */
  check: number | null;
  /** Tên nước theo lối ghi quen thuộc; rỗng ở thế đầu ván. */
  text: string;
};

export type PieceLetters<Kind extends string> = Record<Kind, string>;
