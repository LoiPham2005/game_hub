import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { colorOf } from "./wheel";

export const wheelStyle = {
  "--game": "#6b1f63",
  "--game-edge": "#3f0f3a",
  "--game-ink": "#ffffff",
} as CSSProperties;

/** Đường viền một ô: từ tâm ra rìa, `start` và `span` tính bằng độ. */
export function slicePath(radius: number, start: number, span: number): string {
  const at = (angle: number) => {
    const turn = (angle * Math.PI) / 180;
    return `${(Math.cos(turn) * radius).toFixed(2)} ${(Math.sin(turn) * radius).toFixed(2)}`;
  };
  return `M0 0L${at(start)}A${radius} ${radius} 0 ${span > 180 ? 1 : 0} 1 ${at(start + span)}Z`;
}

/** Tranh bìa trên kệ game, cùng khung 400 × 300 với các game khác. */
export function WheelArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      style={{ background: "#6b1f63" }}
      className={cn("block", className)}
      aria-hidden="true"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d={slicePath(320, i * 30, 15)}
          fill="#7f2b75"
          transform="translate(196 152)"
        />
      ))}
      <g transform="translate(196 152)">
        <circle cy="8" r="128" fill="#2c0a29" fillOpacity="0.5" />
        <circle r="126" fill="#a86a00" />
        <circle r="121" fill="#f7b924" />
        <g transform="rotate(-12)">
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={slicePath(103, i * 45, 45)} fill={colorOf(i, 8).fill} />
          ))}
        </g>
        {Array.from({ length: 16 }, (_, i) => (
          <circle
            key={i}
            cx={Math.cos((i * Math.PI) / 8) * 112}
            cy={Math.sin((i * Math.PI) / 8) * 112}
            r="5.5"
            fill={i % 2 ? "#fffbe0" : "#ff6b3d"}
          />
        ))}
        <circle r="31" fill="#a86a00" />
        <circle r="27" fill="#ffffff" />
        <path d="M-9-13 14 0-9 13Z" fill="#e5383b" />
        <path
          d="M92 0 138-20V20Z"
          fill="#ffffff"
          stroke="#2c0a29"
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>
      <g fill="none" strokeLinecap="round" strokeWidth="9">
        <path d="M34 70 46 52" stroke="#ffd023" />
        <path d="M58 236 40 250" stroke="#19b5c4" />
        <path d="M352 52 368 66" stroke="#ef5da8" />
        <path d="M356 238 372 228" stroke="#ff8c1a" />
      </g>
    </svg>
  );
}
