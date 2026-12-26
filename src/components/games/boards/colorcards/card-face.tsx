import { memo, type ReactNode } from "react";
import {
  DRAW_TWO,
  REVERSE,
  SKIP,
  WILD,
  WILD_FOUR,
  colorOf,
  faceOf,
  isWild,
} from "@/games/colorcards/cards";

/** Bốn chất: lửa, nắng, lá, sóng. Mỗi chất có hình riêng để người mù màu vẫn phân biệt được. */
export const SUITS = [
  { id: "fire", main: "#e63a35", deep: "#8d1722", light: "#ff8a3a", glow: "#ffc94a" },
  { id: "sun", main: "#f6b01a", deep: "#9a5200", light: "#ffd257", glow: "#fff0a8" },
  { id: "leaf", main: "#2ea35c", deep: "#0f5733", light: "#5fcb7f", glow: "#b7f0a8" },
  { id: "wave", main: "#2a78db", deep: "#123c85", light: "#6fb4ff", glow: "#c3e6ff" },
] as const;

const NIGHT = { main: "#33246b", deep: "#170f3d" };

const SUIT_PATHS: ReactNode[] = [
  <path
    key="fire"
    d="M12.6 1.5C13.4 6 19.5 8.6 19.5 15a7.5 7.5 0 0 1-15 0c0-3.6 2.4-5.2 2.7-8.6 2 .9 3.2 2.3 3.4 4.2 1.6-2.4 2.4-5.3 2-9.1z"
  />,
  <g key="sun">
    <circle cx="12" cy="12" r="5" />
    {Array.from({ length: 8 }, (_, i) => (
      <path key={i} d="M10.7 5.2L12 .8l1.3 4.4z" transform={`rotate(${i * 45} 12 12)`} />
    ))}
  </g>,
  <path
    key="leaf"
    d="M21.5 2.5C10 2.5 3.5 7.5 3.5 15c0 1.5.2 2.8.6 4L2.5 21.5l1.6.9L6 19.6C8 21 10 21.5 12 21.2 19 20 21.5 11.5 21.5 2.5zM17 7C13.5 12.5 10 15.5 6.2 17.8 8.5 13 12 9.5 17 7z"
    fillRule="evenodd"
  />,
  <path
    key="wave"
    d="M1.5 20.5C1.5 10 7 3.5 14.5 3.5c5 0 8 3 8 6.8-2-2.3-5.3-2.5-6.6-.4-1.5 2.5.6 5.3 6.6 5-1.2 3.6-4.5 5.6-9 5.6z"
  />,
];

export function SuitIcon({ suit, className }: { suit: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      {SUIT_PATHS[suit]}
    </svg>
  );
}

/** Cảnh ở chân lá bài, mỗi chất một kiểu. Khung 100 × 150. */
const SCENES: ReactNode[] = [
  <g key="fire">
    <path
      d="M0 150V92C9 100 12 86 7 70c17 9 21 24 18 37 10-9 12-24 6-42 20 12 26 32 21 48 10-7 14-19 11-37 15 11 19 25 15 38 8-6 10-16 8-26 9 8 13 16 14 24v38z"
      fill="#ff7a2c"
    />
    <path
      d="M0 150v-30c8 6 11-3 9-13 12 6 15 17 13 25 8-6 11-15 7-27 14 8 18 22 15 32 9-5 12-14 10-25 11 7 14 17 11 26 7-3 9-9 8-16 10 5 16 13 27 11v17z"
      fill="#ffc53d"
    />
  </g>,
  <g key="sun">
    {Array.from({ length: 9 }, (_, i) => (
      <path
        key={i}
        d="M50 158L42 -40h16z"
        fill="#ffcf4d"
        transform={`rotate(${(i - 4) * 20} 50 158)`}
      />
    ))}
    <circle cx="50" cy="158" r="50" fill="#ff9d1c" />
    <circle cx="50" cy="158" r="38" fill="#ffe27a" />
  </g>,
  <g key="leaf">
    {(
      [
        [2, 152, -14, "#1c7a43"],
        [98, 152, 14, "#1c7a43"],
        [26, 158, -22, "#56c179"],
        [74, 158, 22, "#56c179"],
        [50, 160, 0, "#8fdf8c"],
      ] as const
    ).map(([x, y, turn, fill]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <path d="M0 0C-26-18-20-52 0-78 20-52 26-18 0 0z" fill={fill} />
        <path
          d="M0 0V-62M0-18l-11-11M0-18l11-11M0-36l-9-9M0-36l9-9"
          stroke="#0f5733"
          strokeWidth="1.6"
          fill="none"
          opacity=".55"
        />
      </g>
    ))}
  </g>,
  <g key="wave" strokeWidth="3.5">
    {[
      [0, 112],
      [34, 112],
      [68, 112],
      [102, 112],
      [17, 130],
      [51, 130],
      [85, 130],
      [0, 148],
      [34, 148],
      [68, 148],
      [102, 148],
    ].map(([x, y]) => (
      <g key={`${x}-${y}`} fill="#1d5fb8" stroke="#9fd2ff">
        <circle cx={x} cy={y} r="18" />
        <circle cx={x} cy={y} r="11" />
        <circle cx={x} cy={y} r="4" fill="#eaf6ff" stroke="none" />
      </g>
    ))}
  </g>,
];

/** Chong chóng bốn cánh, mỗi cánh một chất: dấu hiệu riêng của bộ bài này. */
export function Pinwheel({ mono, className }: { mono?: boolean; className?: string }) {
  return (
    <g className={className}>
      {SUITS.map(({ id, main, light }, index) => (
        <g key={id} transform={`rotate(${index * 90})`}>
          <path
            d="M0 0C-4-14-2-28 8-38 22-34 30-22 30-6 20-2 10 0 0 0z"
            fill={mono ? "#6a4fc0" : main}
          />
          <path
            d="M0 0C6-10 10-22 8-38 22-34 30-22 30-6 20-2 10 0 0 0z"
            fill={mono ? "#8f74e6" : light}
          />
        </g>
      ))}
      <circle r="5.5" fill="#fff6df" stroke="#170f3d" strokeWidth="2.5" />
    </g>
  );
}

function SleepingCat({ deep }: { deep: string }) {
  return (
    <g stroke={deep} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path
        d="M-27 4L-25-22-11-13C-4-15.5 4-15.5 11-13L25-22 27 4C28 18 15 25 0 25S-28 18-27 4z"
        fill="#fffaf0"
      />
      <path d="M-5-14.5L-3.5-6M0-15V-5M5-14.5L3.5-6" fill="none" />
      <path d="M-17 4c2.5 3.5 7.5 3.5 10 0M7 4c2.5 3.5 7.5 3.5 10 0" fill="none" />
      <path d="M-2.5 9.5h5L0 12z" fill={deep} />
      <path d="M0 12.5c-1 3.5-5 3.5-6 1M0 12.5c1 3.5 5 3.5 6 1" fill="none" strokeWidth="2.2" />
      <ellipse cx="-17" cy="12.5" rx="4" ry="2.6" fill="#ffb3a6" stroke="none" />
      <ellipse cx="17" cy="12.5" rx="4" ry="2.6" fill="#ffb3a6" stroke="none" />
      <path d="M17-32h9l-9 10h9M29-45h7l-7 8h7" fill="none" stroke="#fffaf0" strokeWidth="3.6" />
    </g>
  );
}

function Koi({ body, spot, deep }: { body: string; spot: string; deep: string }) {
  return (
    <g stroke={deep} strokeWidth="2.6" strokeLinejoin="round">
      <path
        d="M-26 12C-30-12-12-30 10-27l1-9 17 15L9-6l1-9C-3-17-13-7-12 8-15 14-20 16-26 12z"
        fill={body}
      />
      <path d="M-25 0c1-8 6-15 13-19 3 4 2 10-3 14-3 3-6 5-10 5z" fill={spot} stroke="none" />
      <circle cx="13" cy="-25" r="1.8" fill={deep} stroke="none" />
      <path d="M-26 12c-3 4-7 6-11 6 4-4 5-9 5-14M-26 12c4 2 7 6 7 10-5-1-9-4-11-8" fill={spot} />
    </g>
  );
}

function MiniCard({
  x,
  y,
  turn,
  fill,
  deep,
}: {
  x: number;
  y: number;
  turn: number;
  fill: string;
  deep: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect
        x="-15"
        y="-22"
        width="30"
        height="44"
        rx="5"
        fill="#fffaf0"
        stroke={deep}
        strokeWidth="2.6"
      />
      <rect x="-10.5" y="-17.5" width="21" height="35" rx="3" fill={fill} />
    </g>
  );
}

/** Chữ to có viền đậm, đọc được trên mọi nền. */
function Big({
  children,
  y,
  size,
  deep,
}: {
  children: ReactNode;
  y: number;
  size: number;
  deep: string;
}) {
  return (
    <text
      x="50"
      y={y}
      fontSize={size}
      textAnchor="middle"
      fill="#fffaf0"
      stroke={deep}
      strokeWidth={size * 0.17}
      paintOrder="stroke"
      strokeLinejoin="round"
      className="cc-digit"
    >
      {children}
    </text>
  );
}

function CornerMark({ face, deep }: { face: number; deep: string }) {
  const ink = {
    stroke: deep,
    strokeWidth: 5,
    paintOrder: "stroke",
    strokeLinejoin: "round",
  } as const;
  if (face < SKIP) {
    return (
      <text
        x="0"
        y="9"
        fontSize="25"
        textAnchor="middle"
        fill="#fffaf0"
        className="cc-digit"
        {...ink}
      >
        {face}
      </text>
    );
  }
  if (face === SKIP) {
    return (
      <g fill="none" stroke="#fffaf0" strokeWidth="3.6">
        <circle r="8" />
        <path d="M-5.6 5.6L5.6-5.6" />
      </g>
    );
  }
  if (face === REVERSE) {
    return (
      <g
        fill="none"
        stroke="#fffaf0"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M-8-3H7M3-8l5 5-5 4.5M8 4H-7M-3-.5l-5 4.5 5 5" />
      </g>
    );
  }
  if (face === WILD) return <Pinwheel className="cc-corner-wheel" />;
  return (
    <text
      x="1"
      y="8"
      fontSize="20"
      textAnchor="middle"
      fill="#fffaf0"
      className="cc-digit"
      {...ink}
    >
      {face === DRAW_TWO ? "+2" : "+4"}
    </text>
  );
}

function Center({ card }: { card: number }) {
  const face = faceOf(card);
  const suit = SUITS[colorOf(card) ?? 0]!;
  if (face < SKIP) {
    return (
      <>
        <Big y={95} size={80} deep={suit.deep}>
          {face}
        </Big>
        {(face === 6 || face === 9) && (
          <path d="M36 108h28" stroke={suit.deep} strokeWidth="6" strokeLinecap="round" />
        )}
      </>
    );
  }
  if (face === SKIP) {
    return (
      <g transform="translate(48 78) scale(1.15)">
        <SleepingCat deep={suit.deep} />
      </g>
    );
  }
  if (face === REVERSE) {
    return (
      <g transform="translate(50 74)">
        <g transform="translate(-5 -7)">
          <Koi body="#fffaf0" spot="#ff8a3a" deep={suit.deep} />
        </g>
        <g transform="rotate(180) translate(-5 -7)">
          <Koi body="#ffe27a" spot="#fffaf0" deep={suit.deep} />
        </g>
      </g>
    );
  }
  if (face === DRAW_TWO) {
    return (
      <>
        <MiniCard x={37} y={56} turn={-14} fill={suit.light} deep={suit.deep} />
        <MiniCard x={62} y={60} turn={12} fill={suit.main} deep={suit.deep} />
        <Big y={114} size={48} deep={suit.deep}>
          +2
        </Big>
      </>
    );
  }
  if (face === WILD_FOUR) {
    return (
      <>
        <g transform="translate(50 58) scale(1.05)">
          <Pinwheel />
        </g>
        <Big y={124} size={50} deep={NIGHT.deep}>
          +4
        </Big>
      </>
    );
  }
  return (
    <g transform="translate(50 75) scale(1.25)">
      <Pinwheel />
    </g>
  );
}

const STARS = [
  [18, 60, 1.6],
  [84, 40, 2],
  [12, 112, 2],
  [88, 104, 1.5],
  [70, 18, 1.5],
  [34, 134, 1.6],
  [48, 22, 1.2],
] as const;

export const CardFace = memo(function CardFace({ card }: { card: number }) {
  const color = colorOf(card);
  const suit = color === null ? NIGHT : SUITS[color]!;
  const corner = (
    <g transform="translate(17 20)">
      <CornerMark face={faceOf(card)} deep={suit.deep} />
      {color !== null && (
        <g
          transform="translate(-6 13) scale(.5)"
          fill="#fffaf0"
          stroke={suit.deep}
          strokeWidth="5"
          paintOrder="stroke"
        >
          {SUIT_PATHS[color]}
        </g>
      )}
    </g>
  );
  return (
    <svg
      viewBox="0 0 100 150"
      className="cc-face"
      style={{ background: suit.main }}
      aria-hidden="true"
    >
      {isWild(card) ? (
        <>
          <path d="M0 0H100V150H0z" fill="#271a57" />
          <circle cx="50" cy="75" r="46" fill="#43308a" />
          {STARS.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#ffe9a8" />
          ))}
        </>
      ) : (
        SCENES[color!]
      )}
      <Center card={card} />
      {corner}
      <g transform="rotate(180 50 75)">{corner}</g>
    </svg>
  );
});

/** Lưng bài: chong chóng tím trên nền hoa văn vảy. */
export const CardBack = memo(function CardBack() {
  return (
    <svg
      viewBox="0 0 100 150"
      className="cc-face"
      style={{ background: "#2a1c5e" }}
      aria-hidden="true"
    >
      <g fill="none" stroke="#4b3796" strokeWidth="2.5">
        {[0, 25, 50, 75, 100].flatMap((x) =>
          [0, 25, 50, 75, 100, 125, 150].map((y) => (
            <path key={`${x}-${y}`} d={`M${x} ${y - 12.5}l12.5 12.5-12.5 12.5-12.5-12.5z`} />
          )),
        )}
      </g>
      <circle cx="50" cy="75" r="38" fill="#1b1145" stroke="#f3c969" strokeWidth="3" />
      <g transform="translate(50 75) scale(.8)">
        <Pinwheel mono />
      </g>
      <rect
        x="6"
        y="6"
        width="88"
        height="138"
        rx="7"
        fill="none"
        stroke="#f3c969"
        strokeWidth="2"
      />
    </svg>
  );
});
