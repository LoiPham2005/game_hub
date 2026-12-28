import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useMuted } from "../sound";

const STORAGE_KEY = "game-voice";

const watchVoices = (onChange: () => void) => {
  if (!("speechSynthesis" in window)) return () => {};
  speechSynthesis.addEventListener("voiceschanged", onChange);
  return () => speechSynthesis.removeEventListener("voiceschanged", onChange);
};
const findVoice = (locale: string) =>
  "speechSynthesis" in window
    ? // Android ghi `vi_VN`, máy khác ghi `vi-VN`.
      speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith(locale))
    : undefined;

/** Giọng đọc có sẵn trong máy hô số thành tiếng; máy không có giọng đúng tiếng thì thôi. */
export function useVoice(locale: string) {
  const isMuted = useMuted();
  const hasVoice = useSyncExternalStore(
    watchVoices,
    () => findVoice(locale) !== undefined,
    () => false,
  );
  const [isOn, setIsOn] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const isSpeaking = hasVoice && isOn && !isMuted;

  useEffect(() => {
    if (!isSpeaking) return;
    return () => speechSynthesis.cancel();
  }, [isSpeaking]);

  /** `isNext`: đọc nối sau câu đang đọc thay vì cắt ngang. */
  const say = useCallback(
    (text: string, { rate = 1, isNext = false } = {}) => {
      const voice = isSpeaking && findVoice(locale);
      if (!voice) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = rate;
      if (!isNext) speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    },
    [isSpeaking, locale],
  );

  const toggle = () => {
    try {
      localStorage.setItem(STORAGE_KEY, isOn ? "0" : "1");
    } catch {
      // Trình duyệt chặn lưu trữ: chỉ mất phần nhớ lựa chọn.
    }
    setIsOn(!isOn);
  };

  return { hasVoice, isOn, toggle, say };
}
