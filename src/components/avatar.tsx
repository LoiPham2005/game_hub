import type { ReactNode } from "react";
import type { AvatarId } from "@/lib/avatars";
import { cn } from "@/lib/cn";

const INK = "#2a1d18";

/** Vẽ một bên (tai, sừng, râu) rồi lật sang bên kia. */
function Pair({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="matrix(-1 0 0 1 64 0)">{children}</g>
    </>
  );
}

function Eyes({ y, dx, r = 3 }: { y: number; dx: number; r?: number }) {
  return (
    <Pair>
      <circle cx={32 - dx} cy={y} r={r} fill={INK} />
    </Pair>
  );
}

function Smile({ y, color = INK }: { y: number; color?: string }) {
  return (
    <path
      d={`M26.5 ${y}q2.7 3.6 5.5 0q2.8 3.6 5.5 0`}
      fill="none"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** Mỗi nhân vật một nền và một khuôn mặt trong khung 64 × 64. */
export const AVATARS: Record<AvatarId, { color: string; face: ReactNode }> = {
  rat: {
    color: "#5b8def",
    face: (
      <>
        <Pair>
          <circle cx="15" cy="23" r="10.5" fill="#97a2b6" />
          <circle cx="15" cy="23" r="6.5" fill="#f3a9bb" />
        </Pair>
        <path d="M14 36c0-11 8-18 18-18s18 7 18 18c0 10-9 20-18 20S14 46 14 36z" fill="#b9c2d1" />
        <ellipse cx="32" cy="47" rx="9" ry="7" fill="#eceff5" />
        <rect x="29" y="48" width="6" height="6" rx="1.2" fill="#fff" />
        <circle cx="32" cy="43" r="3.4" fill="#e8718d" />
        <Pair>
          <path
            d="M20 45 9 42M20 48.500 9 50"
            stroke="#8792a6"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </Pair>
        <Eyes y={34} dx={8} />
      </>
    ),
  },
  buffalo: {
    color: "#8ccb74",
    face: (
      <>
        <Pair>
          <path d="M24 25C9 27 1 17 6 6c4 9 10 11 20 11z" fill="#f5e6c8" />
          <ellipse cx="11" cy="32" rx="8" ry="4.500" transform="rotate(18 11 32)" fill="#4a3c3e" />
        </Pair>
        <path d="M17 24c4-7 26-7 30 0l-2 21c-1 8-25 8-26 0z" fill="#64525a" />
        <ellipse cx="32" cy="48" rx="14" ry="9.500" fill="#a98d8f" />
        <Pair>
          <ellipse cx="27" cy="46" rx="2" ry="2.600" fill={INK} />
        </Pair>
        <path
          d="M27 52.500q5 3 10 0"
          fill="none"
          stroke={INK}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <Eyes y={32} dx={8} />
      </>
    ),
  },
  tiger: {
    color: "#2b9a78",
    face: (
      <>
        <Pair>
          <circle cx="16" cy="20" r="8.500" fill="#f2912a" />
          <circle cx="16" cy="20" r="4.500" fill="#fff1dc" />
        </Pair>
        <circle cx="32" cy="36" r="21" fill="#f8a236" />
        <Pair>
          <path
            d="M25.500 17.500l1.500 6M11.500 32l7 1.500M12 40l6.500-.5"
            stroke={INK}
            strokeWidth="3.200"
            strokeLinecap="round"
          />
          <ellipse cx="26" cy="46" rx="8" ry="6.500" fill="#fff1dc" />
        </Pair>
        <path d="M32 15.500v9" stroke={INK} strokeWidth="3.200" strokeLinecap="round" />
        <path d="M28 40h8l-4 4.500z" fill={INK} stroke={INK} strokeLinejoin="round" />
        <Smile y={46.5} />
        <Eyes y={34} dx={8.5} />
      </>
    ),
  },
  cat: {
    color: "#a873dd",
    face: (
      <>
        <Pair>
          <path d="M12 33V11c0-2 2-2.500 3.500-1.500L31 20z" fill="#ffe6c2" />
          <path d="M16 26V16l8 5.500z" fill="#f5a5a5" />
        </Pair>
        <ellipse cx="32" cy="37" rx="21" ry="18" fill="#ffe6c2" />
        <path d="M33 19c11 0 20 7 20 18-9 3-19-3-20-18z" fill="#ef9a4a" />
        <path d="M29 41h6l-3 3.500z" fill="#e8718d" stroke="#e8718d" strokeLinejoin="round" />
        <Smile y={45.5} />
        <Pair>
          <path
            d="M18 43 6 41M18 46.500 7 49"
            stroke="#a98763"
            strokeWidth="1.600"
            strokeLinecap="round"
          />
        </Pair>
        <Eyes y={36} dx={9} r={3.3} />
      </>
    ),
  },
  dragon: {
    color: "#c5372c",
    face: (
      <>
        <Pair>
          <path
            d="M23 20c-3-4-4-9-3-15M20.500 12 13 8"
            fill="none"
            stroke="#ffd257"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path d="M16 24 3 21l7 8-8 4 9 5-5 7 12-2z" fill="#ffb52e" />
        </Pair>
        <path
          d="M14 32c0-10 8-15 18-15s18 5 18 15c0 6-3 9-4 13-2 8-7 12-14 12s-12-4-14-12c-1-4-4-7-4-13z"
          fill="#36b56e"
        />
        <ellipse cx="32" cy="47" rx="12.500" ry="8.500" fill="#8be0a4" />
        <Pair>
          <ellipse cx="27.500" cy="44" rx="1.900" ry="1.500" fill={INK} />
          <path d="M18 27.500l8 2.500" stroke="#1d7f49" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M20 47C12 47 11 54 5 53"
            fill="none"
            stroke="#ffd257"
            strokeWidth="2.400"
            strokeLinecap="round"
          />
        </Pair>
        <path
          d="M26 50.500q6 4 12 0"
          fill="none"
          stroke={INK}
          strokeWidth="1.800"
          strokeLinecap="round"
        />
        <Eyes y={34} dx={8} r={3.2} />
      </>
    ),
  },
  snake: {
    color: "#f6c445",
    face: (
      <>
        <ellipse cx="32" cy="56" rx="26" ry="9" fill="#2f8048" />
        <ellipse cx="32" cy="49" rx="19" ry="8" fill="#3c9c59" />
        <path d="M24 30h16v18c0 5-16 5-16 0z" fill="#48b26a" />
        <path d="M28 36h8v13c0 2-8 2-8 0z" fill="#d9f2b4" />
        <path
          d="M32 34v9m0 0-3.500 4m3.500-4 3.500 4"
          fill="none"
          stroke="#e0364a"
          strokeWidth="2.200"
          strokeLinecap="round"
        />
        <path d="M13 23c0-10 8-15 19-15s19 5 19 15c0 9-9 14-19 14s-19-5-19-14z" fill="#48b26a" />
        <path d="M32 11l4.500 5-4.500 5-4.500-5z" fill="#2f8048" />
        <path
          d="M25 31q7 4 14 0"
          fill="none"
          stroke={INK}
          strokeWidth="1.800"
          strokeLinecap="round"
        />
        <Eyes y={24} dx={11} r={3.4} />
      </>
    ),
  },
  horse: {
    color: "#43aab8",
    face: (
      <>
        <path d="M34 9c13 0 18 9 17 24-1 9-3 15-8 19z" fill="#4a2814" />
        <Pair>
          <path d="M20 24 18 7c4 1 9 5 11 10z" fill="#a4622f" />
        </Pair>
        <path
          d="M18 28c0-8 6-13 14-13s14 5 14 13l-3 18c-1 8-5 12-11 12s-10-4-11-12z"
          fill="#b87238"
        />
        <path d="M22 13c4-6 16-7 20 0-2 7-6 13-11 16-1-6-4-12-9-16z" fill="#4a2814" />
        <ellipse cx="32" cy="49" rx="11.500" ry="9" fill="#e9bd8d" />
        <Pair>
          <ellipse cx="27.500" cy="47" rx="1.900" ry="2.500" fill={INK} />
        </Pair>
        <path
          d="M28 53q4 2.500 8 0"
          fill="none"
          stroke={INK}
          strokeWidth="1.800"
          strokeLinecap="round"
        />
        <Eyes y={34} dx={9} />
      </>
    ),
  },
  goat: {
    color: "#ee8157",
    face: (
      <>
        <Pair>
          <path d="M27 21C24 7 9 3 5 17c6-5 11-1 13 8z" fill="#7d5b41" />
          <path d="M19 28C10 25 4 29 3 36c7 2 13 0 17-3z" fill="#e6dccb" />
        </Pair>
        <path d="M25 50h14l-7 13z" fill="#d8ccb7" />
        <path d="M17 29c0-8 6-12 15-12s15 4 15 12l-4 17c-2 7-6 9-11 9s-9-2-11-9z" fill="#fffaf0" />
        <circle cx="32" cy="18" r="6" fill="#e6dccb" />
        <circle cx="26" cy="20" r="4.500" fill="#e6dccb" />
        <circle cx="38" cy="20" r="4.500" fill="#e6dccb" />
        <path d="M28.500 43h7L32 46.500z" fill="#d98a83" stroke="#d98a83" strokeLinejoin="round" />
        <Smile y={48} />
        <Eyes y={34} dx={8.5} />
      </>
    ),
  },
  monkey: {
    color: "#ffcf5c",
    face: (
      <>
        <Pair>
          <circle cx="10.500" cy="34" r="8" fill="#7b4a2b" />
          <circle cx="10.500" cy="34" r="4.500" fill="#f3c8a0" />
        </Pair>
        <path d="M32 6c2 3 5 4 8 5l-8 6-8-6c3-1 6-2 8-5z" fill="#7b4a2b" />
        <circle cx="32" cy="34" r="21.500" fill="#7b4a2b" />
        <Pair>
          <circle cx="25" cy="31" r="9" fill="#f3c8a0" />
        </Pair>
        <ellipse cx="32" cy="44" rx="14.500" ry="10" fill="#f3c8a0" />
        <Pair>
          <circle cx="30" cy="40" r="1.300" fill={INK} />
        </Pair>
        <path
          d="M24.500 45.500q7.500 8 15 0z"
          fill="#fff"
          stroke={INK}
          strokeWidth="1.800"
          strokeLinejoin="round"
        />
        <Eyes y={32} dx={7.5} />
      </>
    ),
  },
  rooster: {
    color: "#3f72d8",
    face: (
      <>
        <path d="M17 21c-3-8 4-12 8-7 0-9 13-10 14 0 5-5 12 0 8 7z" fill="#e23b3b" />
        <path d="M12 40c0-13 8-23 20-23s20 10 20 23c0 10-8 17-20 17s-20-7-20-17z" fill="#fff6e2" />
        <Pair>
          <ellipse cx="28.500" cy="51" rx="4" ry="6" fill="#e23b3b" />
          <ellipse cx="17.500" cy="42" rx="3.500" ry="2.500" fill="#ffc3b0" />
        </Pair>
        <path
          d="M23 39.500 32 35l9 4.500-9 9z"
          fill="#f7a823"
          stroke="#f7a823"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M23.500 40h17" stroke="#c87b0a" strokeWidth="1.600" strokeLinecap="round" />
        <Eyes y={33} dx={10} />
      </>
    ),
  },
  dog: {
    color: "#e5658d",
    face: (
      <>
        <path d="M12 34c0-12 8-19 20-19s20 7 20 19-8 22-20 22-20-10-20-22z" fill="#f7dcb4" />
        <circle cx="41" cy="33" r="8" fill="#c98a55" />
        <Pair>
          <path d="M21 16C8 13 1 26 5 41c1 5 7 5 9 0 2-6 2-13 7-25z" fill="#8a5733" />
        </Pair>
        <ellipse cx="32" cy="45" rx="11" ry="8.500" fill="#fffaf0" />
        <path d="M28.500 48h7v5.500a3.500 3.500 0 0 1-7 0z" fill="#ee6a7f" />
        <ellipse cx="32" cy="41" rx="4.500" ry="3.300" fill={INK} />
        <Smile y={46.5} />
        <Eyes y={33} dx={9} />
      </>
    ),
  },
  pig: {
    color: "#6cc793",
    face: (
      <>
        <Pair>
          <path d="M12 31C7 22 7 14 10 10c7 0 14 4 17 10z" fill="#ee8ba4" />
        </Pair>
        <circle cx="32" cy="36" r="21" fill="#fbbccb" />
        <Pair>
          <circle cx="17.500" cy="42" r="4" fill="#f69db2" />
        </Pair>
        <ellipse cx="32" cy="42" rx="10" ry="7.500" fill="#ee8ba4" />
        <Pair>
          <ellipse cx="28.500" cy="42" rx="2" ry="3" fill="#8d3d55" />
        </Pair>
        <path
          d="M27.500 52.500q4.500 2.800 9 0"
          fill="none"
          stroke="#8d3d55"
          strokeWidth="1.800"
          strokeLinecap="round"
        />
        <Eyes y={32} dx={9.5} />
      </>
    ),
  },
};

/** Ảnh đại diện. Trang trí: tên người luôn nằm ngay bên cạnh nên không cần đọc lên. */
export function Avatar({ id, className }: { id: AvatarId; className?: string }) {
  const { color, face } = AVATARS[id];
  return (
    <svg
      viewBox="0 0 64 64"
      style={{ background: color }}
      className={cn("size-9 flex-none rounded-full", className)}
      aria-hidden="true"
    >
      {face}
    </svg>
  );
}
