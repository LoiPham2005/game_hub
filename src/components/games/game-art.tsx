import type { GameId } from "@/games/catalog";

/** Tranh minh hoạ của từng game, cắt tràn mép mảng màu. */
export function GameArt({ gameId }: { gameId: GameId }) {
  const Art = { caro: CaroArt, ludo: LudoArt, tienlen: TienLenArt }[gameId];
  return (
    <svg
      className="art"
      viewBox="0 0 400 460"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
    >
      <Art />
    </svg>
  );
}

function CaroArt() {
  const cell = 58;
  const stones: [number, number, "x" | "o"][] = [
    [1, 4, "x"],
    [2, 3, "x"],
    [3, 2, "x"],
    [4, 1, "x"],
    [2, 2, "o"],
    [3, 3, "o"],
    [1, 3, "o"],
    [4, 4, "o"],
  ];
  return (
    <g transform="translate(62 -52) rotate(9)">
      <rect x="10" y="12" width={cell * 6} height={cell * 6} fill="#143a80" />
      <rect width={cell * 6} height={cell * 6} fill="#fbfaf2" />
      {Array.from({ length: 5 }, (_, i) => (
        <path
          key={i}
          d={`M${(i + 1) * cell} 0V${cell * 6}M0 ${(i + 1) * cell}H${cell * 6}`}
          stroke="#a9c8e6"
          strokeWidth="2"
        />
      ))}
      {stones.map(([row, col, stone]) => (
        <g
          key={`${row}-${col}`}
          transform={`translate(${(col + 0.5) * cell} ${(row + 0.5) * cell})`}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
        >
          {stone === "x" ? (
            <path d="M-15 -16L16 15M15 -15L-16 16" stroke="#d3302a" />
          ) : (
            <circle r="16" stroke="#1d57b8" />
          )}
        </g>
      ))}
    </g>
  );
}

function Horse({ x, y, fill, shade }: { x: number; y: number; fill: string; shade: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="8" cy="112" rx="58" ry="13" fill="#c98f0c" />
      <path d="M-46 108Q0 128 46 108L36 84H-36Z" fill={shade} />
      <path
        d="M-32 86C-34 48 -12 38 -14 14C-26 24 -42 34 -54 28C-62 22 -58 8 -48 0C-36 -14 -28 -34 -10 -44L-8 -60L6 -46C36 -36 48 4 40 44C38 60 34 72 34 86Z"
        fill={fill}
      />
      <path d="M6 -46C36 -36 48 4 40 44C38 60 34 72 34 86H12C24 40 26 -8 6 -46Z" fill={shade} />
      <circle cx="-18" cy="-16" r="4.5" fill="#fff" />
    </g>
  );
}

function LudoArt() {
  return (
    <g>
      <g transform="rotate(-8 200 200)">
        {Array.from({ length: 9 }, (_, i) => (
          <circle
            key={i}
            cx={-10 + i * 54}
            cy="262"
            r="22"
            fill="#fffdf6"
            stroke="#c98f0c"
            strokeWidth="3"
          />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx="314" cy={208 - i * 54} r="22" fill="#d3302a" opacity={1 - i * 0.12} />
        ))}
      </g>
      <Horse x={112} y={140} fill="#d3302a" shade="#a11f1a" />
      <Horse x={222} y={128} fill="#1d57b8" shade="#143f88" />
      <g transform="translate(318 236) rotate(14)">
        <rect x="-34" y="-28" width="72" height="72" rx="14" fill="#c98f0c" />
        <rect x="-38" y="-38" width="72" height="72" rx="14" fill="#fffdf6" />
        {[-20, 16].flatMap((cx) =>
          [-22, -2, 18].map((cy) => (
            <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="6" fill="#221803" />
          )),
        )}
      </g>
    </g>
  );
}

function TienLenArt() {
  const cards = [
    { rank: "10", suit: "♠", red: false },
    { rank: "J", suit: "♦", red: true },
    { rank: "Q", suit: "♣", red: false },
    { rank: "K", suit: "♥", red: true },
    { rank: "A", suit: "♠", red: false },
  ];
  return (
    <g transform="translate(196 560)">
      {cards.map((card, i) => (
        <g key={card.rank} transform={`rotate(${(i - 2) * 13})`}>
          <rect
            x="-52"
            y="-470"
            width="104"
            height="150"
            rx="11"
            fill="#fffefa"
            stroke="#851b13"
            strokeWidth="5"
          />
          <g fill={card.red ? "#c4241b" : "#17191c"} textAnchor="middle" fontWeight="800">
            <text x="-31" y="-438" fontSize="27" letterSpacing="-2">
              {card.rank}
            </text>
            <text x="-31" y="-413" fontSize="25">
              {card.suit}
              {"\uFE0E"}
            </text>
            <text x="14" y="-336" fontSize="56">
              {card.suit}
              {"\uFE0E"}
            </text>
          </g>
        </g>
      ))}
    </g>
  );
}
