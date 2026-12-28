import type { CSSProperties } from "react";
import { CELLS } from "@/games/baucua/logic";
import { SymbolArt } from "./symbol-art";

/** Chỗ nằm trên đĩa, tính theo bề ngang đĩa, và góc xoay. */
const SPOTS = [
  { x: -17, y: -9, turn: 24 },
  { x: 16, y: -13, turn: -30 },
  { x: 1, y: 12, turn: -8 },
];

export function Die({ value, index, isLit }: { value: number; index: number; isLit: boolean }) {
  const { x, y, turn } = SPOTS[index]!;
  return (
    <div
      className="bc-die"
      data-lit={isLit || undefined}
      style={{ "--x": x, "--y": y, "--turn": `${turn}deg` } as CSSProperties}
    >
      <div className="bc-cube">
        <span className="bc-face-top">
          <SymbolArt cell={value} />
        </span>
        <span className="bc-face-front">
          <SymbolArt cell={(value + 1) % CELLS} />
        </span>
        <span className="bc-face-left">
          <SymbolArt cell={(value + 4) % CELLS} />
        </span>
        <span className="bc-face-right">
          <SymbolArt cell={(value + 2) % CELLS} />
        </span>
      </div>
    </div>
  );
}

/** Bông sen lam vẽ trên men sứ. */
function Lotus({ transform }: { transform: string }) {
  return (
    <g
      transform={transform}
      fill="none"
      stroke="#2456a8"
      strokeWidth="2.600"
      strokeLinejoin="round"
    >
      <path d="M0 12C-7 4-7-8 0-16 7-8 7 4 0 12Z" fill="#6f9bdc" />
      <path
        d="M0 12C-12 10-18 0-17-9-9-8-5-2-4 4M0 12C12 10 18 0 17-9 9-8 5-2 4 4"
        fill="#a9c6ee"
      />
      <path d="M-22 14Q0 24 22 14" />
    </g>
  );
}

export function Plate() {
  return (
    <svg viewBox="0 0 300 236" className="bc-plate" aria-hidden="true">
      <ellipse cx="150" cy="132" rx="146" ry="100" fill="rgb(0 0 0 / 0.28)" />
      <ellipse cx="150" cy="118" rx="146" ry="104" fill="#c9d3e2" />
      <ellipse cx="150" cy="113" rx="146" ry="103" fill="#fbfdff" />
      <ellipse cx="150" cy="113" rx="138" ry="96" fill="none" stroke="#2456a8" strokeWidth="4" />
      <ellipse
        cx="150"
        cy="113"
        rx="124"
        ry="85"
        fill="none"
        stroke="#5d8ad0"
        strokeWidth="9"
        strokeDasharray="3 13"
        strokeLinecap="round"
      />
      <ellipse cx="150" cy="115" rx="108" ry="73" fill="#e6edf7" />
      <ellipse cx="150" cy="118" rx="106" ry="70" fill="#f7faff" stroke="#2456a8" strokeWidth="2" />
    </svg>
  );
}

export function BowlLid() {
  return (
    <svg viewBox="0 0 240 200" aria-hidden="true">
      <defs>
        <linearGradient id="bc-porcelain" x1="0" x2="1">
          <stop offset="0" stopColor="#c4d1e6" />
          <stop offset="0.3" stopColor="#ffffff" />
          <stop offset="0.65" stopColor="#eef3fb" />
          <stop offset="1" stopColor="#a9bad6" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="166" rx="118" ry="32" fill="rgb(0 0 0 / 0.25)" />
      <path
        d="M4 150C4 66 62 28 120 28S236 66 236 150C236 172 184 188 120 188S4 172 4 150Z"
        fill="url(#bc-porcelain)"
      />
      <path d="M82 32C84 18 96 12 120 12S156 18 158 32C150 42 90 42 82 32Z" fill="#dfe7f4" />
      <ellipse
        cx="120"
        cy="17"
        rx="34"
        ry="8"
        fill="#f8fbff"
        stroke="#2456a8"
        strokeWidth="2.500"
      />
      <path
        d="M6 142C16 164 66 176 120 176S224 164 234 142M8 130C22 150 70 162 120 162S218 150 232 130"
        fill="none"
        stroke="#2456a8"
        strokeWidth="3"
      />
      <path
        d="M52 62C70 74 96 78 120 78S170 74 188 62"
        fill="none"
        stroke="#5d8ad0"
        strokeWidth="3"
      />
      <Lotus transform="translate(120 118) scale(1.5)" />
      <Lotus transform="translate(54 108) rotate(14) scale(1.05)" />
      <Lotus transform="translate(186 108) rotate(-14) scale(1.05)" />
      <path
        d="M40 96C48 66 70 50 94 44"
        fill="none"
        stroke="#fff"
        strokeWidth="9"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}
