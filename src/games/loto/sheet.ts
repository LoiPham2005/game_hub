import { randomInt, shuffle } from "../rng";
import type { Rng } from "../types";

export const ROWS = 9;
export const COLUMNS = 9;
export const ROW_NUMBERS = 5;
export const HIGHEST = 90;

/** Tờ dò: 81 ô theo hàng, ô trống là 0. Mỗi hàng và mỗi cột có đúng 5 số. */
export type Sheet = number[];

/** Cột 1 giữ 1–9, cột 2 giữ 10–19, … cột 9 giữ 80–90. */
export const columnOf = (number: number) => Math.min(COLUMNS - 1, Math.floor(number / 10));

function numbersOfColumn(column: number): number[] {
  const first = column === 0 ? 1 : column * 10;
  const last = column === COLUMNS - 1 ? HIGHEST : column * 10 + 9;
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** Ô nào có số: bắt đầu từ mẫu xoay vòng rồi hoán đổi ngẫu nhiên, luôn giữ 5 số mỗi hàng mỗi cột. */
function createPattern(rng: Rng): boolean[][] {
  const rows = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, column) => (row * 2 + column) % COLUMNS < ROW_NUMBERS),
  );
  for (let i = 0; i < 400; i++) {
    const a = rows[randomInt(rng, ROWS)]!;
    const b = rows[randomInt(rng, ROWS)]!;
    const x = randomInt(rng, COLUMNS);
    const y = randomInt(rng, COLUMNS);
    if (a[x] && b[y] && !a[y] && !b[x]) {
      a[x] = b[y] = false;
      a[y] = b[x] = true;
    }
  }
  return rows;
}

export function createSheet(rng: Rng): Sheet {
  const pattern = createPattern(rng);
  const sheet: Sheet = Array<number>(ROWS * COLUMNS).fill(0);
  for (let column = 0; column < COLUMNS; column++) {
    const numbers = shuffle(numbersOfColumn(column), rng);
    // Mỗi khối ba hàng xếp số từ nhỏ tới lớn, như tờ dò in sẵn.
    for (let block = 0; block < ROWS; block += 3) {
      const rows = [block, block + 1, block + 2].filter((row) => pattern[row]![column]);
      const picked = numbers.splice(0, rows.length).toSorted((a, b) => a - b);
      rows.forEach((row, index) => (sheet[row * COLUMNS + column] = picked[index]!));
    }
  }
  return sheet;
}

export const rowNumbers = (sheet: Sheet, row: number) =>
  sheet.slice(row * COLUMNS, (row + 1) * COLUMNS).filter((number) => number > 0);

/** Các số còn thiếu của từng hàng. */
export function missingByRow(sheet: Sheet, marked: readonly number[]): number[][] {
  return Array.from({ length: ROWS }, (_, row) =>
    rowNumbers(sheet, row).filter((number) => !marked.includes(number)),
  );
}

export const fullRows = (sheet: Sheet, marked: readonly number[]) =>
  missingByRow(sheet, marked).flatMap((missing, row) => (missing.length === 0 ? [row] : []));

/** Còn thiếu ít nhất mấy số nữa thì đủ `goal` hàng. */
export function distance(sheet: Sheet, marked: readonly number[], goal: number): number {
  return missingByRow(sheet, marked)
    .map((missing) => missing.length)
    .toSorted((a, b) => a - b)
    .slice(0, goal)
    .reduce((sum, count) => sum + count, 0);
}

/** Đang chờ: ra trúng một trong các số này là kinh. */
export function waitingFor(sheet: Sheet, marked: readonly number[], goal: number): number[] {
  if (distance(sheet, marked, goal) !== 1) return [];
  const rows = missingByRow(sheet, marked).filter((missing) => missing.length === 1);
  return rows.flat().toSorted((a, b) => a - b);
}
