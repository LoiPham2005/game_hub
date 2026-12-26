"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

/** Kiểu bàn người chơi thích, nhớ trên máy này. */
export function useBoardStyle<Value extends string>(
  key: string,
  values: readonly [Value, ...Value[]],
): [Value, (value: Value) => void] {
  const storageKey = `board_style_${key}`;
  const stored = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const choose = (value: Value) => {
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // Trình duyệt chặn lưu trữ thì thôi, bàn vẫn chơi được với kiểu mặc định.
    }
    listeners.forEach((listener) => listener());
  };
  return [values.find((value) => value === stored) ?? values[0], choose];
}

/** Hàng ô màu để đổi kiểu bàn; màu từng ô lấy từ `data-skin` trong games.css. */
export function StylePicker<Value extends string>({
  label,
  values,
  value,
  nameOf,
  onChoose,
}: {
  label: string;
  values: readonly Value[];
  value: Value;
  nameOf: (value: Value) => string;
  onChoose: (value: Value) => void;
}) {
  return (
    <div role="group" aria-label={label} className="skins">
      {values.map((skin) => (
        <button
          key={skin}
          type="button"
          data-skin={skin}
          aria-pressed={skin === value}
          aria-label={nameOf(skin)}
          title={nameOf(skin)}
          onClick={() => onChoose(skin)}
        />
      ))}
    </div>
  );
}
