import type { ReactNode } from "react";

const BASE = "M11.500 35h25v6h-25z";
/** Hình quân cờ vua trong khung 48 × 48. */
const SHAPES: Record<string, ReactNode> = {
  p: (
    <>
      <path d="M24 7.500a7 7 0 0 1 4.700 12.200H31v4h-3c.400 5 2 8 5.500 11.300h-19C18 31.700 19.600 28.700 20 23.700h-3v-4h2.300A7 7 0 0 1 24 7.500z" />
      <path d={BASE} />
    </>
  ),
  r: (
    <>
      <path d="M12.500 8h5.500v4.500h3.300V8h5.400v4.500H30V8h5.500v9.500L31 21.500 32.500 35h-17L17 21.500l-4.500-4z" />
      <path d={BASE} />
    </>
  ),
  n: (
    <>
      <path d="M14.500 35c.500-6 8.500-9 9-15.500L17 25c-2 1.600-5 1-6-1.200-.800-1.700-.400-3.200.500-4.700L16.800 11V5.500l5.200 3.200C31 9.300 36.500 16 36.500 26c0 3.500-.800 6-2 9z" />
      <circle cx="20.500" cy="15" r="1.400" />
      <path d={BASE} />
    </>
  ),
  b: (
    <>
      <path d="M24 4a3 3 0 0 1 2.200 5c4.800 4.200 7.300 8.500 7.300 13 0 3.400-1.700 6-4.300 7.500L30.500 35h-13l1.300-5.500c-2.600-1.500-4.300-4.100-4.300-7.500 0-4.500 2.500-8.800 7.300-13A3 3 0 0 1 24 4z" />
      <path d="M28.500 14.500l-6 6.500" fill="none" />
      <path d={BASE} />
    </>
  ),
  q: (
    <>
      <path d="M13 35 8.500 14.500l7.800 8L17.500 9 24 20.500 30.500 9l1.200 13.500 7.800-8L35 35z" />
      <circle cx="8.300" cy="12.500" r="2.500" />
      <circle cx="17.300" cy="7" r="2.500" />
      <circle cx="30.700" cy="7" r="2.500" />
      <circle cx="39.700" cy="12.500" r="2.500" />
      <path d={BASE} />
    </>
  ),
  k: (
    <>
      <path d="M22 3h4v4h4v4h-4v10h-4V11h-4V7h4z" />
      <path d="M13.500 35C6 27.500 7 16.500 15.500 16.500c4.500 0 7 2.500 8.500 6 1.500-3.500 4-6 8.500-6C41 16.500 42 27.500 34.500 35z" />
      <path d={BASE} />
    </>
  ),
};

const INK = { white: ["#fffdf6", "#2b2438"], black: ["#322a40", "#f1ebdf"] } as const;

/** `letter`: chữ hoa là quân trắng, chữ thường là quân đen. */
export function ChessPiece({ letter }: { letter: string }) {
  const side = letter === letter.toUpperCase() ? "white" : "black";
  const [fill, line] = INK[side];
  return (
    <g
      data-side={side}
      fill={fill}
      stroke={line}
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {SHAPES[letter.toLowerCase()]}
    </g>
  );
}
