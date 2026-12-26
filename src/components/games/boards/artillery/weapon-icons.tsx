import type { ReactNode } from "react";
import type { WeaponId } from "@/games/artillery/weapons";

const INK = "#241a2e";

const ICONS: Record<WeaponId, ReactNode> = {
  shell: (
    <>
      <circle cx="19" cy="23" r="12.5" fill={INK} />
      <circle cx="19" cy="23" r="10.5" fill="#5b627e" />
      <circle cx="15.5" cy="19" r="3.2" fill="#ffffff" opacity="0.8" />
      <path d="M27 14 32 9" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M35 2 36 7 39.5 8 36 10 35 14.5 32.5 10.5 28 10 31 7.5Z" fill="#ffb52e" />
    </>
  ),
  triple: (
    <>
      {[
        [12, 27],
        [28, 27],
        [20, 13],
      ].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="8.8" fill={INK} />
          <circle cx={x} cy={y} r="7" fill="#e8323f" />
          <circle cx={x! - 2} cy={y! - 2.5} r="2" fill="#ffffff" opacity="0.8" />
        </g>
      ))}
    </>
  ),
  bouncer: (
    <>
      <circle cx="20" cy="17" r="13" fill={INK} />
      <circle cx="20" cy="17" r="11" fill="#ff5fa2" />
      <path
        d="M11.5 11.5q7 5.5 0 11M28.5 11.5q-7 5.5 0 11"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.6"
      />
      <path
        d="M9 34q11 5 22 0"
        fill="none"
        stroke="#ff9ac5"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  drill: (
    <g transform="rotate(48 20 20)">
      <path d="M2 11H20L38 20 20 29H2Z" fill={INK} />
      <path d="M4.5 13.5H17V26.5H4.5Z" fill="#ff9a2e" />
      <path d="M19 13.5 34 20 19 26.5Z" fill="#d5dbea" />
      <path d="M22.5 15 20.5 25.5M27 17 25.5 23.5" stroke="#77809c" strokeWidth="2" />
    </g>
  ),
  kite: (
    <>
      <path d="M24 2 38 15 22 28 9 13Z" fill={INK} />
      <path d="M24 5 35 15 22 25 12 13.5Z" fill="#e8323f" />
      <path d="M24 5 35 15 12 13.5Z" fill="#ffd23c" />
      <path
        d="M21 27q-9 0-7 5t-9 5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </>
  ),
  storm: (
    <>
      <path d="M36 4 17 16 24 24Z" fill="#ff7a1f" />
      <path d="M31 9 15 18 22 25Z" fill="#ffc23c" />
      <path
        d="M15 14.5 18 21.5 25.5 22.2 19.8 27.2 21.5 34.5 15 30.7 8.5 34.5 10.2 27.2 4.5 22.2 12 21.5Z"
        fill="#ffe27a"
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </>
  ),
};

export function WeaponIcon({ id }: { id: WeaponId }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}
