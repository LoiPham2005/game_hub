"use client";

import { useSyncExternalStore } from "react";

type Sound = "place" | "roll" | "kick" | "turn" | "win" | "lose" | "ball" | "rail" | "pocket";

/** [tần số Hz, bắt đầu s, dài s] — tổng hợp bằng WebAudio, không cần tệp âm thanh. */
const NOTES: Record<Sound, [number, number, number][]> = {
  place: [[320, 0, 0.06]],
  roll: [
    [210, 0, 0.04],
    [260, 0.07, 0.04],
    [190, 0.14, 0.05],
  ],
  kick: [
    [240, 0, 0.08],
    [120, 0.08, 0.16],
  ],
  ball: [[1500, 0, 0.03]],
  rail: [[170, 0, 0.06]],
  pocket: [
    [260, 0, 0.07],
    [130, 0.06, 0.12],
  ],
  turn: [
    [660, 0, 0.09],
    [880, 0.1, 0.12],
  ],
  win: [
    [523, 0, 0.12],
    [659, 0.12, 0.12],
    [784, 0.24, 0.12],
    [1047, 0.36, 0.28],
  ],
  lose: [
    [330, 0, 0.18],
    [247, 0.18, 0.3],
  ],
};

const STORAGE_KEY = "game-muted";
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

const isMuted = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất phần nhớ lựa chọn.
  }
  listeners.forEach((listener) => listener());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isMuted,
    () => false,
  );
}

/** `volume`: 0 tới 1. */
export function playSound(sound: Sound, volume = 1): void {
  if (isMuted()) return;
  context ??= new AudioContext();
  // Trình duyệt chỉ cho phát sau khi người dùng đã chạm vào trang.
  if (context.state === "suspended") void context.resume();
  if (context.state !== "running") return;

  for (const [frequency, start, length] of NOTES[sound]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = context.currentTime + start;
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.16 * volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
}
