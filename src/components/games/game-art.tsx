import { SymbolArt } from "./boards/baucua/symbol-art";
import type { CSSProperties, ReactNode } from "react";
import type { GameId } from "@/games/catalog";
import { cn } from "@/lib/cn";
import { ChessPiece } from "./chess-pieces";
import { WolfHead } from "./werewolf-art";

type GameLook = {
  /** Màu hộp game. */
  color: string;
  /** Cùng tông, đậm hơn: cạnh dưới của hộp. */
  edge: string;
  /** Màu chữ đọc được trên `color`. */
  ink: string;
  /** Tranh trong khung 400 × 300. Phần quan trọng nằm giữa ô 300 × 300 vì ảnh nhỏ bị cắt vuông. Không dùng `<text>`. */
  Art: () => ReactNode;
};

/** Diện mạo từng game. Mọi màn hình (kệ game, sảnh, phòng, xếp hạng) đều lấy từ đây. */
export const GAME_LOOKS: Record<GameId, GameLook> = {
  caro: { color: "#1d4ea8", edge: "#143a80", ink: "#ffffff", Art: CaroArt },
  ludo: { color: "#f3b21b", edge: "#c98f0c", ink: "#221803", Art: LudoArt },
  tienlen: { color: "#b92c22", edge: "#851b13", ink: "#ffffff", Art: TienLenArt },
  chess: { color: "#6a4ba3", edge: "#4c3379", ink: "#ffffff", Art: ChessArt },
  xiangqi: { color: "#b9682a", edge: "#8a4a19", ink: "#ffffff", Art: XiangqiArt },
  billiards: { color: "#128079", edge: "#0a5a55", ink: "#ffffff", Art: BilliardsArt },
  werewolf: { color: "#2b2a63", edge: "#15153a", ink: "#ffffff", Art: WerewolfArt },
  bomber: { color: "#ff8a3c", edge: "#b8470f", ink: "#2b1206", Art: BomberArt },
  tycoon: { color: "#1f9e8f", edge: "#0f665c", ink: "#ffffff", Art: TycoonArt },
  racing: { color: "#e8323f", edge: "#9c1a29", ink: "#ffffff", Art: RacingArt },
  artillery: { color: "#2f8fd8", edge: "#1a5f9c", ink: "#ffffff", Art: ArtilleryArt },
  colorcards: { color: "#5a3fc0", edge: "#38238a", ink: "#ffffff", Art: ColorCardsArt },
  snake: { color: "#6cbf3c", edge: "#3f7d22", ink: "#12240a", Art: SnakeArt },
  brawl: { color: "#d8342f", edge: "#8f1a1d", ink: "#ffffff", Art: BrawlArt },
  loto: { color: "#e2571f", edge: "#9a2f0c", ink: "#ffffff", Art: LotoArt },
  baucua: { color: "#0f7a6b", edge: "#07493f", ink: "#ffffff", Art: BauCuaArt },
  claypot: { color: "#c4477a", edge: "#7d2450", ink: "#ffffff", Art: ClaypotArt },
  shootout: { color: "#e8622c", edge: "#7c2410", ink: "#ffffff", Art: ShootoutArt },
  fishing: { color: "#037ea4", edge: "#045071", ink: "#ffffff", Art: FishingArt },
  archery: { color: "#ab4a28", edge: "#733518", ink: "#ffffff", Art: ArcheryArt },
  blocks: { color: "#352a73", edge: "#201c4b", ink: "#ffffff", Art: BlocksArt },
  zombie: { color: "#46315d", edge: "#211730", ink: "#ffffff", Art: ZombieArt },
  prophunt: { color: "#087c83", edge: "#06404e", ink: "#ffffff", Art: PropHuntArt },
  tanks: { color: "#4f8f3c", edge: "#254a1c", ink: "#ffffff", Art: TanksArt },
  badminton: { color: "#12805c", edge: "#0a4a35", ink: "#ffffff", Art: BadmintonArt },
  football: { color: "#2f9a45", edge: "#15592a", ink: "#ffffff", Art: FootballArt },
};

export function gameStyle(gameId: GameId): CSSProperties {
  const { color, edge, ink } = GAME_LOOKS[gameId];
  return { "--game": color, "--game-edge": edge, "--game-ink": ink } as CSSProperties;
}

export function GameArt({ gameId, className }: { gameId: GameId; className?: string }) {
  const { Art, color } = GAME_LOOKS[gameId];
  return (
    <svg
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      style={{ background: color }}
      className={cn("block", className)}
      aria-hidden="true"
    >
      <Art />
    </svg>
  );
}

/** Ảnh vuông nhỏ đứng cạnh tên game trong danh sách. */
export function GameThumb({ gameId, className }: { gameId: GameId; className?: string }) {
  return (
    <GameArt
      gameId={gameId}
      className={cn("size-12 flex-none rounded-token-sm ring-1 ring-line", className)}
    />
  );
}

/** Bật nhảy đập cầu cắm qua lưới. */
function ShootoutArt() {
  const rays = Array.from({ length: 12 }, (_, index) => index * 30);
  return (
    <g>
      <path d="M0 0H400V300H0Z" fill="#ffb14a" />
      <path d="M0 96H400V300H0Z" fill="#ff8a3c" />
      <circle cx="292" cy="112" r="62" fill="#ffe08a" />
      <circle cx="292" cy="112" r="46" fill="#fff3c4" />
      <path d="M36 214V44H52V214ZM30 52L132 74V84L30 64ZM116 82H120V120H116Z" fill="#a83a1e" />
      <path d="M0 150H116V206H0Z" fill="#2f78c4" />
      <path d="M0 200H146V262H0Z" fill="#d9482f" />
      <path d="M262 176H400V238H262Z" fill="#3b9a5f" />
      <g stroke="#1b1f2a" strokeOpacity="0.28" strokeWidth="4">
        <path d="M14 154V202M32 154V202M50 154V202M68 154V202M86 154V202M104 154V202" />
        <path d="M14 206V258M34 206V258M54 206V258M74 206V258M94 206V258M114 206V258M134 206V258" />
        <path d="M276 180V234M296 180V234M316 180V234M336 180V234M356 180V234M376 180V234" />
      </g>
      <path d="M0 240H400V300H0Z" fill="#6d3a24" />
      <path d="M0 240H400V250H0Z" fill="#8a4c2e" />
      <g fill="#d9322b">
        <path d="M334 206H378V270H334Z" />
        <path d="M330 206H382V214H330ZM330 234H382V242H330ZM330 264H382V272H330Z" fill="#8f1d1a" />
        <path d="M356 218L364 232L356 246L348 232Z" fill="#ffd23c" />
      </g>
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M186 206L172 246L180 284" stroke="#3a4250" strokeWidth="24" />
        <path d="M202 206L226 240L220 284" stroke="#4a5361" strokeWidth="24" />
        <path d="M178 286H190M218 286H232" stroke="#1b1f2a" strokeWidth="16" />
        <path d="M192 142L194 196" stroke="#1d57b8" strokeWidth="54" />
        <path d="M192 146L194 188" stroke="#39414d" strokeWidth="38" />
        <path d="M156 146L158 192" stroke="#143f86" strokeWidth="20" />
      </g>
      <circle cx="196" cy="96" r="29" fill="#f3c49b" />
      <path d="M163 98A33 33 0 0 1 229 92L228 99L172 104Z" fill="#2b72dd" />
      <path d="M196 82H232V96H198Z" fill="#15181e" />
      <path d="M204 85H229V93H205Z" fill="#5fe0ff" />
      <path
        d="M182 150H290V166H262L258 176H238L232 198H218L222 176H204L196 194H180L186 168H166V152Z"
        fill="#20252e"
      />
      <path d="M232 144H258V151H232ZM290 154H314V161H290Z" fill="#59636f" />
      <path
        d="M176 146L186 172L206 172M210 144L238 176"
        fill="none"
        stroke="#1d57b8"
        strokeWidth="17"
        strokeLinecap="round"
      />
      <circle cx="208" cy="172" r="9" fill="#2a303a" />
      <circle cx="240" cy="176" r="9" fill="#2a303a" />
      <g transform="translate(330 157)">
        {rays.map((angle) => (
          <path
            key={angle}
            d="M0 -6L34 0L0 6Z"
            fill={angle % 60 ? "#ffd23c" : "#ffffff"}
            transform={`rotate(${angle})`}
          />
        ))}
        <circle r="12" fill="#ffffff" />
      </g>
      <g fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round">
        <circle cx="104" cy="92" r="24" />
        <path d="M104 58V76M104 108V126M70 92H88M120 92H138" />
      </g>
      <circle cx="104" cy="92" r="4" fill="#ff3b30" />
    </g>
  );
}

function TanksArt() {
  const bricks = [0, 1, 2, 3, 4, 5];
  const links = Array.from({ length: 9 }, (_, index) => index);
  const flames = Array.from({ length: 12 }, (_, index) => index * 30);
  return (
    <g>
      <path d="M0 0H400V300H0Z" fill="#a9e0f7" />
      <circle cx="78" cy="62" r="30" fill="#fff3b8" />
      <path d="M0 140Q70 84 150 122T300 104T400 132V200H0Z" fill="#7fc76a" />
      <path d="M0 176Q110 140 220 166T400 158V300H0Z" fill="#5da84a" />
      <path d="M0 232Q200 210 400 236V300H0Z" fill="#4a8f3c" />
      <g>
        {bricks.map((index) => (
          <path
            key={index}
            d={`M${316 + (index % 2) * 40 - (index > 3 ? 14 : 0)} ${218 - Math.floor(index / 2) * 26}h38v24h-38Z`}
            fill={index % 3 ? "#cf6540" : "#b9502f"}
            stroke="#f3cfa8"
            strokeWidth="4"
          />
        ))}
      </g>
      <g transform="translate(-6 8)">
        <path d="M54 216H262L286 188L262 162H84Z" fill="#c22d26" />
        <path d="M84 162H262L270 172H76Z" fill="#ff7a63" />
        <path d="M60 194H284L264 220H50Z" fill="#8e1c18" />
        <path d="M112 160L128 112H214L234 160Z" fill="#e23b32" />
        <path d="M128 112H214L218 122H125Z" fill="#ff8f78" />
        <path d="M146 112V100H188V112Z" fill="#8e1c18" />
        <path d="M222 122H326V142H230Z" fill="#59636f" />
        <path d="M222 122H326V128H224Z" fill="#8a95a3" />
        <path d="M314 116H338V148H314Z" fill="#2b313c" />
        <path
          d="M171 121L177 133L190 135L180 144L183 157L171 150L159 157L162 144L152 135L165 133Z"
          fill="#ffd23c"
        />
        <path d="M128 112L112 52" stroke="#2b313c" strokeWidth="4" strokeLinecap="round" />
        <path d="M112 52L84 60L114 72Z" fill="#ffd23c" />
        <rect x="42" y="204" width="238" height="62" rx="31" fill="#2a2e37" />
        <rect x="54" y="214" width="214" height="42" rx="21" fill="#4a515e" />
        {[80, 128, 176, 224].map((x) => (
          <g key={x}>
            <circle cx={x + 10} cy="235" r="18" fill="#2a2e37" />
            <circle cx={x + 10} cy="235" r="11" fill="#e8645a" />
            <circle cx={x + 10} cy="235" r="4" fill="#2a2e37" />
          </g>
        ))}
        <g fill="#7f8897">
          {links.map((index) => (
            <path
              key={index}
              d={`M${66 + index * 22} 203h12v7h-12ZM${66 + index * 22} 260h12v7h-12Z`}
            />
          ))}
        </g>
      </g>
      <g transform="translate(352 138)">
        {flames.map((angle) => (
          <path
            key={angle}
            d="M0 -9L46 0L0 9Z"
            fill={angle % 60 ? "#ffb02e" : "#fff0a8"}
            transform={`rotate(${angle})`}
          />
        ))}
        <circle r="17" fill="#ffffff" />
      </g>
      <path d="M0 274Q100 262 200 274T400 272V300H0Z" fill="#3b7a30" />
      <g fill="#2f8f3e">
        <circle cx="22" cy="268" r="26" />
        <circle cx="54" cy="280" r="22" fill="#46ad4a" />
        <circle cx="6" cy="284" r="24" fill="#6cc75a" />
      </g>
    </g>
  );
}

function BadmintonArt() {
  const columns = Array.from({ length: 34 }, (_, index) => index);
  return (
    <g>
      <path d="M0 0H400V300H0Z" fill="#162b5c" />
      <path d="M40 0L-60 230H170ZM360 0L230 230H470Z" fill="#cfe0ff" fillOpacity="0.12" />
      {Array.from({ length: 57 }, (_, index) => (
        <circle
          key={index}
          cx={(index % 19) * 22.4 + (Math.floor(index / 19) % 2) * 11}
          cy={112 + Math.floor(index / 19) * 21}
          r="9"
          fill={["#e8463c", "#f6c342", "#2f7bff", "#f4f1ea", "#5cc48a"][(index * 7) % 5]}
          fillOpacity="0.5"
        />
      ))}
      <path d="M0 176H400V300H0Z" fill="#12805c" />
      <path
        d="M-20 208H420M60 176L-30 300M340 176L430 300M200 176V300"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
      />
      <g stroke="#dfe8f5" strokeOpacity="0.55" strokeWidth="1.6">
        {columns.map((index) => (
          <path key={index} d={`M${index * 12.4} 164V232`} />
        ))}
        <path d="M0 176H400M0 188H400M0 200H400M0 212H400M0 224H400" />
      </g>
      <path d="M0 160H400" stroke="#ffffff" strokeWidth="9" />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M118 176L92 214L56 206" stroke="#e9b48a" strokeWidth="17" />
        <path d="M134 176L160 210L142 244" stroke="#e9b48a" strokeWidth="17" />
        <path d="M58 205L48 204M144 240L141 250" stroke="#ffd23c" strokeWidth="20" />
        <path d="M112 162L142 162" stroke="#2a2f3f" strokeWidth="36" />
        <path d="M130 104L126 150" stroke="#e62e2a" strokeWidth="42" />
        <path d="M116 104L82 86L70 54" stroke="#e9b48a" strokeWidth="14" />
        <path d="M146 100L178 74L194 40" stroke="#e9b48a" strokeWidth="14" />
        <path d="M194 40L214 12" stroke="#20242f" strokeWidth="6" />
      </g>
      <circle cx="138" cy="64" r="21" fill="#e9b48a" />
      <path
        d="M117 62A21 21 0 0 1 158 56Q138 46 117 62Z"
        fill="#1d1519"
        stroke="#1d1519"
        strokeWidth="5"
      />
      <path d="M118 62L158 57" stroke="#ffffff" strokeWidth="5" />
      <g transform="translate(236 -6) rotate(38)">
        <ellipse
          rx="25"
          ry="33"
          fill="#ffffff"
          fillOpacity="0.25"
          stroke="#ffd23c"
          strokeWidth="6"
        />
        <path
          d="M-14 -24V24M-5 -31V31M5 -31V31M14 -24V24M-23 -10H23M-24 0H24M-23 10H23"
          stroke="#ffffff"
          strokeWidth="1.6"
        />
      </g>
      <path d="M250 22L318 92L330 78Z" fill="#ffe14a" fillOpacity="0.75" />
      <path d="M262 26L322 88L327 82Z" fill="#ffffff" />
      <g transform="translate(340 104) rotate(-45)">
        <path d="M-24 -40H24L9 6H-9Z" fill="#ffffff" stroke="#17202f" strokeWidth="4" />
        <path d="M-9 -38L-4 4M9 -38L4 4M0 -38V4" stroke="#aab6c6" strokeWidth="2.5" />
        <path d="M-10 4H10V11H-10Z" fill="#1f9d61" />
        <path d="M-11 11H11A11 14 0 0 1 -11 11Z" fill="#f6ead2" stroke="#17202f" strokeWidth="4" />
      </g>
    </g>
  );
}

/** Cú sút lửa bay vào góc cao, thủ môn với không tới. */
function FootballArt() {
  const net = Array.from({ length: 13 }, (_, index) => index);
  return (
    <g>
      <path d="M0 0H400V300H0Z" fill="#0f2f63" />
      <g fill="#ffe9a8" fillOpacity="0.85">
        <path d="M22 20h52v22H22ZM326 20h52v22h-52Z" />
      </g>
      <path d="M48 42L-30 210H170ZM352 42L230 210H430Z" fill="#ffe9a8" fillOpacity="0.1" />
      {Array.from({ length: 54 }, (_, index) => (
        <circle
          key={index}
          cx={(index % 18) * 23.6 + (Math.floor(index / 18) % 2) * 12}
          cy={74 + Math.floor(index / 18) * 21}
          r="9.5"
          fill={["#e8463c", "#f6c342", "#2f7bff", "#f4f1ea", "#e8463c"][(index * 7) % 5]}
          fillOpacity="0.72"
        />
      ))}
      <path d="M0 132H400V300H0Z" fill="#2f9a45" />
      <path d="M0 164H400V198H0ZM0 236H400V276H0Z" fill="#3bad52" />
      <g stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2">
        {net.map((index) => (
          <path key={index} d={`M${128 + index * 19} 62V214M128 ${62 + index * 12.6}H356`} />
        ))}
      </g>
      <path d="M124 220V56H360V220" fill="none" stroke="#ffffff" strokeWidth="10" />
      <path d="M0 220H400" stroke="#ffffff" strokeWidth="6" />
      <g transform="translate(214 150) rotate(-34)" strokeLinecap="round" strokeWidth="19">
        <path d="M-30 6L-74 22M-30 14L-66 46" stroke="#23303a" />
        <path d="M-30 9H22" stroke="#f4c21f" strokeWidth="34" />
        <path d="M22 2L66 -14M22 14L64 8" stroke="#f4c21f" strokeWidth="15" />
        <circle cx="72" cy="-16" r="10" fill="#ffffff" />
        <circle cx="70" cy="9" r="10" fill="#ffffff" />
        <circle cx="40" cy="6" r="18" fill="#f0c096" />
        <path
          d="M24 -2A18 18 0 0 1 56 -4Q42 -8 24 -2Z"
          fill="#23171a"
          stroke="#23171a"
          strokeWidth="5"
        />
      </g>
      <path
        d="M30 292Q150 250 292 118"
        fill="none"
        stroke="#ff5a1f"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M96 264Q190 220 296 114"
        fill="none"
        stroke="#ffb02e"
        strokeWidth="21"
        strokeLinecap="round"
      />
      <path
        d="M170 224Q236 180 298 112"
        fill="none"
        stroke="#fff0a0"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <circle cx="308" cy="101" r="35" fill="#ffffff" stroke="#17202f" strokeWidth="5" />
      <path
        d="M308 86L322 96L317 112H299L294 96ZM308 66L300 73L308 86L316 73ZM340 90L329 87L322 96L331 107ZM328 128L329 117L317 112L313 124ZM288 128L287 117L299 112L303 124ZM276 90L287 87L294 96L285 107Z"
        fill="#17202f"
      />
    </g>
  );
}

/** Rắn uốn chữ S đuổi theo viên mồi, đội vương miện. */
function SnakeArt() {
  const body = "M66 240C130 282 200 262 176 212C154 166 92 150 112 98C130 52 204 58 226 118";
  const food = [
    [312, 74, "#e8463c", 17],
    [346, 158, "#ffd83d", 13],
    [286, 196, "#ff7fb0", 12],
    [250, 262, "#7a5be0", 14],
    [44, 64, "#ffffff", 12],
    [352, 256, "#2f8fe0", 12],
    [40, 168, "#ff9a2e", 11],
  ] as const;
  return (
    <g strokeLinecap="round" fill="none">
      <path d="M0 0H400V300H0Z" fill="#9ad36a" />
      <path
        d="M20 30q40-30 90 0t90 0M230 24q50-26 110 6M250 226q50-24 120 0M10 288q40-22 90 0"
        stroke="#8bc65b"
        strokeWidth="22"
      />
      <path
        d={body}
        stroke="#2c5a2a"
        strokeOpacity="0.3"
        strokeWidth="62"
        transform="translate(8 14)"
      />
      <path d={body} stroke="#5e1613" strokeWidth="68" />
      <path d={body} stroke="#e8463c" strokeWidth="58" />
      <path
        d={body}
        stroke="#ffb8a8"
        strokeWidth="58"
        strokeLinecap="butt"
        strokeDasharray="17 34"
        strokeDashoffset="-20"
      />
      {food.map(([x, y, color, r]) => (
        <g key={`${x}`} stroke="none">
          <circle cx={x} cy={y + 4} r={r + 3} fill="#2c5a2a" fillOpacity="0.35" />
          <circle cx={x} cy={y} r={r} fill={color} />
          <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.3} fill="#ffffff" fillOpacity="0.8" />
        </g>
      ))}
      <g transform="translate(234 140) rotate(20)">
        <path d="M34 0H66L80-10M66 0 80 10" stroke="#ff4d6d" strokeWidth="7" />
        <g stroke="none">
          <ellipse rx="51" ry="48" fill="#5e1613" />
          <ellipse rx="45" ry="42" fill="#e8463c" />
          <circle cx="15" cy="-22" r="19" fill="#5e1613" />
          <circle cx="15" cy="22" r="19" fill="#5e1613" />
          <circle cx="15" cy="-22" r="16" fill="#ffffff" />
          <circle cx="15" cy="22" r="16" fill="#ffffff" />
          <circle cx="22" cy="-23" r="9" fill="#17121f" />
          <circle cx="22" cy="21" r="9" fill="#17121f" />
          <circle cx="25" cy="-27" r="3" fill="#ffffff" />
          <circle cx="25" cy="17" r="3" fill="#ffffff" />
        </g>
      </g>
      <path
        d="M198 86 192 46 214 62 232 34 246 64 270 52 260 90Z"
        fill="#ffd23c"
        stroke="#7a4a00"
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Bốn lá xoè, mỗi lá một chất, chong chóng ở giữa. */
function ColorCardsArt() {
  const cards = [
    {
      turn: -33,
      main: "#2ea35c",
      light: "#5fcb7f",
      mark: "M0-26C-22-8-16 16 0 28 16 16 22-8 0-26z",
    },
    {
      turn: -11,
      main: "#2a78db",
      light: "#8cc4ff",
      mark: "M-24 18C-24-8-8-26 14-26 6-14 10-2 26 2 20 16 6 22-24 18z",
    },
    { turn: 11, main: "#f6b01a", light: "#ffe27a", mark: "M0-28L8-8 28 0 8 8 0 28-8 8-28 0-8-8z" },
    {
      turn: 33,
      main: "#e63a35",
      light: "#ffc53d",
      mark: "M2-30C4-12 20-8 20 10 20 22 10 28 0 28S-20 22-20 8C-20-2-14-6-12-16-6-12-4-8-3-4 2-10 4-20 2-30z",
    },
  ];
  return (
    <>
      <path d="M0 0H400V300H0z" fill="#2a1c5e" />
      <circle cx="200" cy="170" r="190" fill="#43308a" />
      <circle cx="200" cy="170" r="128" fill="#5a3fc0" />
      {[
        [40, 44, "#ff8a3a"],
        [120, 24, "#ffe27a"],
        [280, 24, "#8cc4ff"],
        [360, 44, "#5fcb7f"],
      ].map(([x, y, fill]) => (
        <g key={x}>
          <path d={`M${x} -4V${y}`} stroke="#170f3d" strokeWidth="3" />
          <ellipse cx={x} cy={y} rx="15" ry="18" fill={String(fill)} />
          <ellipse cx={x} cy={y} rx="7" ry="10" fill="#fff6df" />
        </g>
      ))}
      {cards.map(({ turn, main, light, mark }) => (
        <g key={turn} transform={`translate(200 330) rotate(${turn})`}>
          <rect x="-46" y="-256" width="92" height="138" rx="13" fill="#170f3d" opacity=".4" />
          <rect x="-48" y="-262" width="96" height="140" rx="13" fill="#fff6df" />
          <rect x="-41" y="-255" width="82" height="126" rx="8" fill={main} />
          <path d={mark} transform="translate(0 -196) scale(1.15)" fill={light} />
        </g>
      ))}
      <g transform="translate(200 244)">
        <circle r="46" fill="#170f3d" />
        {["#e63a35", "#f6b01a", "#2ea35c", "#2a78db"].map((fill, index) => (
          <path
            key={fill}
            d="M0 0C-4-14-2-28 8-38 22-34 30-22 30-6 20-2 10 0 0 0z"
            fill={fill}
            transform={`rotate(${index * 90})`}
          />
        ))}
        <circle r="7" fill="#fff6df" />
      </g>
    </>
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
    <g transform="translate(112 -44) rotate(9)">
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

/** Số và chất bài vẽ bằng nét: bộ vẽ ảnh xem trước link (`share-image.tsx`) không hỗ trợ `<text>`. */
const CARD_RANKS = {
  J: "M-1.1 -29H16.4V-18Q16.4 -12.1 14.2 -7.7Q11.9 -3.3 7.4 -0.9Q2.9 1.5 -3.7 1.5Q-8.9 1.5 -12.7 -0.5Q-16.4 -2.4 -16.4 -7.4Q-16.4 -9.4 -15.8 -10.9Q-15.2 -12.4 -14.6 -13.3Q-12.7 -12.9 -11.3 -12.8Q-10 -12.6 -8.3 -12.6Q-4.4 -12.6 -2.8 -14.6Q-1.1 -16.5 -1.1 -20.3ZM16.4 -21.3H-1.1V-60.8Q0.1 -61 2.5 -61.4Q4.9 -61.7 7.1 -61.7Q12.1 -61.7 14.2 -60Q16.4 -58.3 16.4 -53.4Z",
  Q: "M-3.6 -0.6 14.6 -3.8Q17.5 -2.4 20.8 -1.2Q24 0.1 27.3 1.1Q30.6 2.1 33.4 3Q33.5 3.6 33.5 4Q33.5 4.5 33.5 4.9Q33.5 10.6 30.6 13.2Q27.6 15.8 22.8 15.8Q18.2 15.8 13.3 13.2Q8.4 10.7 3.3 5.9ZM29.8 -30.5Q29.8 -20.1 25.6 -12.9Q21.5 -5.7 14.4 -2Q7.2 1.6 -1.9 1.6Q-11 1.6 -18.1 -2.1Q-25.3 -5.8 -29.4 -13Q-33.5 -20.1 -33.5 -30.5Q-33.5 -40.9 -29.3 -48.1Q-25.1 -55.2 -17.9 -58.9Q-10.8 -62.5 -1.9 -62.5Q7 -62.5 14.2 -58.9Q21.4 -55.2 25.6 -48.1Q29.8 -40.9 29.8 -30.5ZM11.8 -30.5Q11.8 -39.4 8.1 -43.9Q4.4 -48.4 -1.9 -48.4Q-8 -48.4 -11.8 -44Q-15.5 -39.5 -15.5 -30.5Q-15.5 -21.4 -11.8 -17Q-8 -12.5 -1.8 -12.5Q4.4 -12.5 8.1 -17Q11.8 -21.4 11.8 -30.5Z",
  K: "M-17.6 -32.6 2.8 -34Q10.5 -25.5 16.7 -18.8Q23 -12.1 26.7 -8.1Q26.7 -3.8 23.8 -1.4Q20.9 1.1 17.1 1.1Q13 1.1 10.4 -0.9Q7.8 -3 5.4 -5.8ZM2.9 -26.5 -20 -24.8 11.7 -61.2Q18.5 -61.2 21.4 -58.7Q24.4 -56.1 24.4 -52.6Q24.4 -50 23.1 -47.7Q21.8 -45.4 18.9 -42.5ZM-26.6 -44.2H-9.1V-0.1Q-10.2 0.2 -12.5 0.5Q-14.8 0.8 -17.2 0.8Q-22.4 0.8 -24.5 -1.1Q-26.6 -2.9 -26.6 -7.5ZM-9.1 -21.1H-26.6V-60.8Q-25.4 -61 -23.1 -61.4Q-20.8 -61.7 -18.5 -61.7Q-13.5 -61.7 -11.3 -60Q-9.1 -58.3 -9.1 -53.4Z",
  A: "M0.3 -45.9H-0.2Q-1.2 -43.1 -2.3 -39.8Q-3.4 -36.5 -4.6 -32.9Q-5.8 -29.2 -6.9 -25.3L-9.1 -14Q-9.7 -12 -10.1 -10.1Q-10.6 -8.2 -11 -6.5Q-11.4 -4.8 -11.8 -3.2Q-12.2 -1.6 -12.7 -0.1Q-14 0.3 -15.6 0.7Q-17.2 1.1 -19.4 1.1Q-24.4 1.1 -26.9 -0.7Q-29.4 -2.4 -29.4 -5.5Q-29.4 -6.9 -29 -8.3Q-28.6 -9.7 -28.1 -11.6Q-27.2 -14.8 -25.6 -19.9Q-24.1 -24.9 -22.1 -30.8Q-20.2 -36.6 -18.2 -42.2Q-16.2 -47.8 -14.7 -52.2Q-13.1 -56.7 -12.2 -58.8Q-10.6 -59.8 -7.1 -60.7Q-3.6 -61.6 -0.2 -61.6Q4.8 -61.6 8.8 -60.2Q12.7 -58.7 13.7 -55.5Q15.4 -50.4 17.5 -43.6Q19.6 -36.7 21.7 -29.2Q23.8 -21.8 25.8 -14.8Q27.8 -7.7 29.3 -2.1Q28.2 -0.8 25.8 0.1Q23.3 1 20.1 1Q15.2 1 13.2 -0.7Q11.3 -2.3 10.4 -5.7L7.9 -15.3L5.9 -25.6Q4.9 -29.5 3.9 -33.1Q2.9 -36.7 2.1 -40Q1.2 -43.2 0.3 -45.9ZM-16.6 -12.6 -9.7 -26.1H12.3L14.4 -12.6Z",
};
const CARD_SUITS = {
  spade: "M0 -10C-12 -1 -11 6 -6 6C-4 6 -2 5 -1 3L-3 10H3L1 3C2 5 4 6 6 6C11 6 12 -1 0 -10Z",
  heart: "M0 10C-13 1 -11 -9 -5 -9C-2 -9 0 -7 0 -5C0 -7 2 -9 5 -9C11 -9 13 1 0 10Z",
  club: "M0 -10A4.6 4.6 0 0 1 3.9 -3A4.6 4.6 0 1 1 1 3L3 10H-3L-1 3A4.6 4.6 0 1 1 -3.9 -3A4.6 4.6 0 0 1 0 -10Z",
  diamond: "M0 -10L7.5 0L0 10L-7.5 0Z",
};

function TienLenArt() {
  const cards = [
    // Lá ngoài cùng: góc ghi số nằm ngoài khung tranh.
    { rank: null, suit: "spade", red: false },
    { rank: "J", suit: "diamond", red: true },
    { rank: "Q", suit: "club", red: false },
    { rank: "K", suit: "heart", red: true },
    { rank: "A", suit: "spade", red: false },
  ] as const;
  return (
    <g transform="translate(200 572) scale(1.05)">
      {cards.map((card, i) => (
        <g key={i} transform={`rotate(${(i - 2) * 13})`}>
          <rect
            x="-52"
            y="-470"
            width="104"
            height="240"
            rx="11"
            fill="#fffefa"
            stroke="#851b13"
            strokeWidth="5"
          />
          <g fill={card.red ? "#c4241b" : "#17191c"}>
            {card.rank && (
              <path d={CARD_RANKS[card.rank]} transform="translate(-31 -437) scale(0.36)" />
            )}
            <path d={CARD_SUITS[card.suit]} transform="translate(-31 -418)" />
            <path d={CARD_SUITS[card.suit]} transform="translate(12 -352) scale(2.5)" />
          </g>
        </g>
      ))}
    </g>
  );
}

function ChessArt() {
  const cell = 86;
  return (
    <g>
      <g transform="translate(-20 84) rotate(-7)">
        {Array.from({ length: 24 }, (_, i) => {
          const [row, col] = [Math.floor(i / 6), i % 6];
          return (
            <rect
              key={i}
              x={col * cell}
              y={row * cell}
              width={cell}
              height={cell}
              fill={(row + col) % 2 ? "#8d72c0" : "#f1ebdf"}
            />
          );
        })}
      </g>
      <g transform="translate(212 6) scale(3.2)">
        <ChessPiece letter="q" />
      </g>
      <g transform="translate(66 34) scale(4.4)">
        <ChessPiece letter="K" />
      </g>
      <g transform="translate(230 146) scale(3)">
        <ChessPiece letter="P" />
      </g>
    </g>
  );
}

/** Chữ trên quân cờ vẽ bằng nét, trong khung 100 × 100. */
const XIANGQI_STROKES = {
  general:
    "M27 6L22 18M14 20V88M14 20H42V48H14M14 58H42V84H14M66 6V96M50 28V76M50 28H84V70Q84 76 76 74",
  chariot: "M16 16H84M26 32H74V64H26ZM26 48H74M10 80H90M50 4V97",
  horse:
    "M24 8V58M24 8H80M24 25H76M24 41H76M51 8V58M24 58H84Q84 92 70 92L62 88M16 70L9 88M34 70L35 85M50 69L54 82M66 68L71 78",
};

function XiangqiDisc({
  x,
  y,
  r,
  color,
  strokes,
}: {
  x: number;
  y: number;
  r: number;
  color: string;
  strokes: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy={r * 0.12} r={r} fill="#6b3d16" />
      <circle r={r} fill="#f7dfae" />
      <circle r={r * 0.84} fill="none" stroke={color} strokeWidth={r * 0.05} />
      <g transform={`scale(${r * 0.0112}) translate(-50 -50)`}>
        <path
          d={strokes}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

function XiangqiArt() {
  return (
    <g>
      <g transform="rotate(6 200 150)">
        <rect x="-60" y="-60" width="520" height="420" fill="#e9b872" />
        <path
          d="M-60 28H460M-60 116H460M-60 204H460M-60 292H460M24 -60V360M112 -60V360M200 -60V360M288 -60V360M376 -60V360M112 116L288 292M288 116L112 292"
          fill="none"
          stroke="#8a4a19"
          strokeWidth="4"
        />
      </g>
      <XiangqiDisc x={284} y={86} r={50} color="#22201d" strokes={XIANGQI_STROKES.horse} />
      <XiangqiDisc x={152} y={138} r={80} color="#c4241b" strokes={XIANGQI_STROKES.general} />
      <XiangqiDisc x={282} y={222} r={54} color="#c4241b" strokes={XIANGQI_STROKES.chariot} />
    </g>
  );
}

function BilliardsArt() {
  const balls = [
    { x: 262, y: 74, color: "#f4bd1a" },
    { x: 308, y: 148, color: "#2458c5", striped: true },
    { x: 222, y: 150, color: "#1b1b20" },
    { x: 264, y: 226, color: "#d8342c", striped: true },
  ];
  return (
    <g>
      <circle cx="372" cy="22" r="58" fill="#0a3b38" />
      <path d="M-30 262L70 196" stroke="#4a2a12" strokeWidth="19" strokeLinecap="round" />
      <path d="M-30 262L64 200" stroke="#e5b877" strokeWidth="13" />
      <path d="M58 204L72 195" stroke="#3d8bd4" strokeWidth="14" />
      {balls.map(({ x, y, color, striped }) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle cx="5" cy="9" r="42" fill="#0a5a55" />
          <circle r="42" fill={striped ? "#fffdf6" : color} />
          {striped && <path d="M-33 -26A42 42 0 0 0 -33 26H33A42 42 0 0 0 33 -26Z" fill={color} />}
          <circle r="20" fill="#fffdf6" />
          {color === "#1b1b20" && (
            <g fill="none" stroke="#1b1b20" strokeWidth="5">
              <circle cy="-6" r="5.5" />
              <circle cy="6.500" r="7" />
            </g>
          )}
        </g>
      ))}
      <circle cx="117" cy="177" r="42" fill="#0a5a55" />
      <circle cx="112" cy="168" r="42" fill="#fffdf6" />
    </g>
  );
}

function WerewolfArt() {
  return (
    <g>
      {[
        [40, 50, 2.5],
        [92, 24, 1.8],
        [350, 40, 2.5],
        [312, 90, 1.8],
        [66, 118, 2],
        [372, 130, 2],
      ].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#ffffff" />
      ))}
      <circle cx="200" cy="140" r="126" fill="#45437f" />
      <circle cx="200" cy="140" r="104" fill="#fdf3cf" />
      <circle cx="146" cy="92" r="16" fill="#efe2b4" />
      <circle cx="262" cy="180" r="12" fill="#efe2b4" />
      <path d="M0 246C80 214 140 232 200 226S330 212 400 242V300H0Z" fill="#15153a" />
      <path
        d="M34 262V240H12L34 206H22L48 160 74 206H62L84 240H62V262ZM338 262V240H316L338 206H326L352 160 378 206H366L388 240H366V262Z"
        fill="#15153a"
      />
      <g transform="translate(82 46) scale(1.18)">
        <WolfHead />
      </g>
    </g>
  );
}

function BomberArt() {
  return (
    <g>
      <path
        d="M448 190L310 207L393 319L267 259L276 398L203 280L135 401L137 262L15 328L92 212L-47 201L81 146L-30 61L108 84L60 -47L164 46L194 -90L231 44L330 -53L289 79L425 51L318 140Z"
        fill="#ffab45"
      />
      <path
        d="M370 213L293 222L315 296L245 263L223 337L182 271L124 321L125 244L49 254L92 190L22 157L93 127L52 62L128 74L128 -3L186 49L228 -16L248 59L318 27L295 101L371 112L312 162Z"
        fill="#ffd257"
      />
      <path
        d="M332 167L287 190L307 237L257 232L249 283L209 252L175 290L158 242L109 255L120 206L72 191L108 155L75 117L125 106L119 56L166 75L188 29L218 70L261 43L264 94L314 94L289 139Z"
        fill="#fff3c2"
      />
      <path d="M0 262H400V300H0Z" fill="#5a9a3e" />
      <path d="M0 262H400V272H0Z" fill="#7cc255" />
      {[34, 318].map((x) => (
        <g key={x} transform={`translate(${x} 216)`}>
          <path d="M0 0H52V52H0Z" fill="#8a5426" />
          <path d="M4 4H48V48H4Z" fill="#c88443" />
          <path d="M8 4H16L48 36V44H40L4 12V4Z" fill="#a4662f" />
          <path d="M0 0H52V7H0ZM0 45H52V52H0Z" fill="#9b5f2c" />
        </g>
      ))}
      <ellipse cx="196" cy="268" rx="84" ry="10" fill="#2f5a22" />
      <path
        d="M238 96C250 60 282 58 292 76"
        fill="none"
        stroke="#7a5a36"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M325 88L307 89L313 107L298 95L290 111L289 93L271 99L283 84L267 76L285 75L279 57L294 69L302 53L303 71L321 65L309 80Z"
        fill="#ff5a2a"
      />
      <path
        d="M313 89L302 88L303 99L296 90L289 99L290 88L279 89L288 82L279 75L290 76L289 65L296 74L303 65L302 76L313 75L304 82Z"
        fill="#fff3c2"
      />
      <circle cx="194" cy="182" r="86" fill="#1f2233" />
      <path
        d="M194 268A86 86 0 0 0 268 138A92 92 0 0 1 130 240A86 86 0 0 0 194 268Z"
        fill="#12141f"
      />
      <path d="M212 90 256 110 246 134 202 114Z" fill="#464b66" />
      <ellipse cx="156" cy="138" rx="24" ry="13" transform="rotate(-38 156 138)" fill="#ffffff" />
      <circle cx="134" cy="168" r="6" fill="#ffffff" />
      <path
        d="M146 176 178 188M242 176 210 188"
        stroke="#ff5a2a"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="168" cy="202" r="12" fill="#ffffff" />
      <circle cx="220" cy="202" r="12" fill="#ffffff" />
      <circle cx="171" cy="203" r="6" fill="#12141f" />
      <circle cx="217" cy="203" r="6" fill="#12141f" />
      <path d="M168 226Q194 250 220 226Z" fill="#ffffff" />
    </g>
  );
}

function TycoonArt() {
  const tiles = ["#d9589f", "#f2c21f", "#4fbfdc", "#ef7f2a", "#7a4cc2", "#23977a"];
  return (
    <g>
      <circle cx="318" cy="62" r="150" fill="#35b5a4" />
      <circle cx="318" cy="62" r="92" fill="#ffd34d" />
      <g transform="translate(-24 206) rotate(-6)">
        <rect x="-20" y="8" width="520" height="150" fill="#0f665c" />
        {tiles.map((color, index) => (
          <g key={color} transform={`translate(${index * 78} 0)`}>
            <rect width="74" height="140" rx="5" fill="#fff7e2" />
            <rect width="74" height="24" fill={color} />
          </g>
        ))}
      </g>
      <g transform="translate(70 92)">
        <path d="M0 128V34H76V128Z" fill="#fff7e2" />
        <path d="M54 128V34H76V128Z" fill="#e2d5b4" />
        <path d="M-14 38 38 -14 90 38Z" fill="#d3302a" />
        <path d="M24 128V88H48V128ZM12 50H30V68H12ZM42 50H60V68H42Z" fill="#7a4a26" />
      </g>
      <g transform="translate(166 26)">
        <path d="M0 188V44H86V188Z" fill="#ffe9b0" />
        <path d="M62 188V44H86V188Z" fill="#e8c877" />
        <path d="M-8 32H94V48H-8Z" fill="#1d57b8" />
        <path d="M43 -20 50 -3 68 -2 54 9 59 27 43 17 27 27 32 9 18 -2 36 -3Z" fill="#d3302a" />
        <path
          d="M12 62H28V80H12ZM38 62H54V80H38ZM12 94H28V112H12ZM38 94H54V112H38ZM12 126H28V144H12ZM38 126H54V144H38Z"
          fill="#1f9e8f"
        />
        <path d="M22 188V158H46V188Z" fill="#7a4a26" />
      </g>
      <g>
        {[0, 1, 2, 3].map((index) => (
          <g key={index} transform={`translate(306 ${232 - index * 17})`}>
            <path d="M-38 0V14A38 13 0 0 0 38 14V0Z" fill="#c98412" />
            <ellipse rx="38" ry="13" fill="#ffd34d" />
          </g>
        ))}
        <ellipse cx="306" cy="181" rx="24" ry="7" fill="none" stroke="#c98412" strokeWidth="4" />
      </g>
      <g transform="translate(100 238) rotate(-14)">
        <rect x="-33" y="-28" width="70" height="70" rx="14" fill="#0f665c" />
        <rect x="-37" y="-37" width="70" height="70" rx="14" fill="#fffdf6" />
        {[-20, -2, 16].map((offset) => (
          <circle key={offset} cx={offset} cy={offset} r="6.500" fill="#d3302a" />
        ))}
      </g>
    </g>
  );
}

function RacingArt() {
  return (
    <g>
      <path d="M0 0H400V160H0Z" fill="#4db8f0" />
      <circle cx="306" cy="60" r="34" fill="#fff0a8" />
      <path d="M-10 160C-4 92 18 62 44 66C66 40 98 74 102 160Z" fill="#3f8f6a" />
      <path d="M84 160C88 108 112 84 132 92C156 78 172 120 176 160Z" fill="#5fb27a" />
      <path d="M296 160C300 100 326 78 350 88C378 70 410 104 412 160Z" fill="#3f8f6a" />
      <path d="M0 152H400V300H0Z" fill="#7ccf5a" />
      <path d="M176 152H226L480 300H-80Z" fill="#f7f7f4" />
      <path d="M179 152H223L440 300H-40Z" fill="#4a4f62" />
      <path
        d="M179 152 172 158H179L183 152ZM163 166 146 180H158L172 166ZM132 192 104 215H122L146 192ZM80 235 30 276H60L102 235ZM223 152 230 158H223L219 152ZM239 166 256 180H244L230 166ZM270 192 298 215H280L256 192ZM322 235 372 276H342L300 235Z"
        fill="#e8323f"
      />
      <path d="M199 158H203L205 176H197ZM196 188H206L210 218H192Z" fill="#ffffff" />
      <g transform="translate(262 158)">
        <path d="M-26 24H26V36H-26Z" fill="#1c2036" />
        <path d="M-20 8H20L24 28H-24Z" fill="#2f7df0" />
        <circle cy="0" r="12" fill="#ffd23c" />
        <path d="M-32 18H-20V38H-32ZM20 18H32V38H20Z" fill="#14172a" />
      </g>
      <path
        d="M100 262C64 256 38 268 22 288L84 292ZM300 262C336 256 362 268 378 288L316 292Z"
        fill="#fff3d6"
      />
      <g transform="translate(200 214)">
        <ellipse cy="66" rx="112" ry="13" fill="#2b2f42" />
        <path d="M-104 6H-66V66H-104ZM66 6H104V66H66Z" fill="#14172a" />
        <path d="M-100 16H-90V56H-100ZM90 16H100V56H90Z" fill="#3a4060" />
        <path d="M-70 52 -58 6H58L70 52Z" fill="#e8323f" />
        <path d="M-70 52H70V62H-70Z" fill="#9c1a29" />
        <path d="M-84 -22H84V-6H-84Z" fill="#ff5a4e" />
        <path d="M-90 -30H-78V4H-90ZM78 -30H90V4H78Z" fill="#9c1a29" />
        <path d="M-46 -6H-36V10H-46ZM36 -6H46V10H36Z" fill="#14172a" />
        <path d="M-34 -10C-34 -34 34 -34 34 -10V8H-34Z" fill="#ffffff" />
        <circle cy="-48" r="36" fill="#ffd23c" />
        <path d="M-7 -84H7V-14H-7Z" fill="#e8323f" />
        <path d="M-36 -46H36V-36H-36Z" fill="#ffffff" />
        <circle cx="-28" cy="38" r="13" fill="#c9cfda" />
        <circle cx="28" cy="38" r="13" fill="#c9cfda" />
        <circle cx="-28" cy="38" r="7" fill="#14172a" />
        <circle cx="28" cy="38" r="7" fill="#14172a" />
        <path
          d="M-40 38C-42 58 -34 74 -28 90C-22 74 -14 58 -16 38ZM16 38C14 58 22 74 28 90C34 74 42 58 40 38Z"
          fill="#ff8a1f"
        />
        <path
          d="M-34 40C-35 54 -31 62 -28 72C-25 62 -21 54 -22 40ZM22 40C21 54 25 62 28 72C31 62 35 54 34 40Z"
          fill="#ffe27a"
        />
      </g>
    </g>
  );
}

function ArtilleryArt() {
  return (
    <g>
      <path d="M0 0H400V300H0Z" fill="#59b8ee" />
      <path
        d="M200 150-60-40H40ZM200 150 130-40H230ZM200 150 330-40H450ZM200 150 460 60V160Z"
        fill="#7fcbf5"
      />
      <circle cx="322" cy="62" r="34" fill="#fff0b5" />
      <path
        d="M0 206C50 150 92 158 128 196C170 146 226 150 262 196C300 158 352 160 400 200V300H0Z"
        fill="#3f9bd0"
      />
      <path d="M0 238C60 214 118 214 176 240C240 268 320 250 400 226V300H0Z" fill="#8a5a34" />
      <path
        d="M0 230C60 206 118 206 176 232C240 260 320 242 400 218V234C320 258 240 276 176 248C118 222 60 222 0 246Z"
        fill="#7ccf5a"
      />
      <path
        d="M196 128C226 74 270 58 312 92"
        fill="none"
        stroke="#ffffff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="1 17"
      />
      <path
        d="M344 128 330 104 318 118 304 88 298 116 272 104 286 128 262 140 288 148 278 172 302 158 312 184 322 158 346 168 334 146 362 140Z"
        fill="#ff7a1f"
      />
      <path
        d="M330 130 320 118 314 126 306 108 302 126 286 122 296 134 284 142 298 146 294 158 306 150 312 164 318 150 330 154 324 144 340 138Z"
        fill="#ffe27a"
      />
      <g transform="translate(118 196)">
        <ellipse cy="38" rx="72" ry="8" fill="#4f8f3a" />
        <circle cx="-14" cy="-52" r="40" fill="#241a2e" />
        <circle cx="-14" cy="-52" r="35" fill="#ffb24d" />
        <path
          d="M-46-70-50-100-26-84ZM18-70 22-100-2-84Z"
          fill="#ffb24d"
          stroke="#241a2e"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path d="M-20-86H-8L-14-68ZM-48-56-34-52-47-46ZM20-56 6-52 19-46Z" fill="#241a2e" />
        <circle cx="-26" cy="-52" r="5" fill="#241a2e" />
        <circle cx="0" cy="-52" r="5" fill="#241a2e" />
        <ellipse cx="-13" cy="-37" rx="14" ry="10" fill="#fff3dc" />
        <path d="M-18-42H-8L-13-36Z" fill="#241a2e" />
        <g transform="rotate(-42)">
          <path d="M-14-20H72V20H-14Z" fill="#241a2e" />
          <path d="M-8-14H66V14H-8Z" fill="#5b627e" />
          <path d="M-8-14H66V-6H-8Z" fill="#98a1c0" />
          <path d="M62-25H88V25H62Z" fill="#241a2e" />
          <path d="M67-20H83V20H67Z" fill="#e8323f" />
        </g>
        <path d="M-58-12Q-58-22-48-22H42Q54-22 54-10V18H-58Z" fill="#241a2e" />
        <path d="M-52-10Q-52-16-46-16H40Q48-16 48-8V12H-52Z" fill="#e8323f" />
        <path d="M-46-12H40V-6H-46Z" fill="#ff8a80" />
        {[-32, 30].map((x) => (
          <g key={x} transform={`translate(${x} 16)`}>
            <circle r="23" fill="#241a2e" />
            <circle r="16" fill="#b98650" />
            <path d="M-15 0H15M0-15V15" stroke="#6d4726" strokeWidth="5" />
            <circle r="6" fill="#ffd75a" />
          </g>
        ))}
      </g>
    </g>
  );
}

/** Rồng và Hổ đấm chạm nhau, tia sét chia đôi tấm hình. */
function BrawlArt() {
  const ink = { stroke: "#1b1230", strokeWidth: 5, strokeLinejoin: "round" } as const;
  return (
    <>
      <path d="M0 0H232L176 150 218 150 160 300H0Z" fill="#1f56b8" />
      {[-34, -14, 8, 30].map((turn) => (
        <path
          key={turn}
          d="M200 150 440 120V180Z"
          fill="#f0564a"
          transform={`rotate(${turn} 200 150)`}
        />
      ))}
      {[150, 172, 194, 214].map((turn) => (
        <path
          key={turn}
          d="M200 150 440 122V178Z"
          fill="#3a76d8"
          transform={`rotate(${turn} 200 150)`}
        />
      ))}
      <path d="M238-6 178 142H214L158 306 262 122H222L268-6Z" fill="#ffd23e" {...ink} />
      <g transform="translate(96 124) scale(2.15)">
        <path
          d="M-6-24-18-34-19-23-33-25-27-13-40-9-28-1-39 8-26 9-30 21-14 18-4 10Z"
          fill="#e8452c"
          {...ink}
          strokeWidth="3"
        />
        <path
          d="M-9-20C-13-31-22-38-31-39-26-33-23-26-19-15ZM6-23C5-33-1-41-9-44-6-36-5-30-5-21Z"
          fill="#ffd75e"
          {...ink}
          strokeWidth="3"
        />
        <path
          d="M-22-2C-23-18-12-26 1-26 13-26 19-19 22-10 32-11 39-6 39 2 39 7 37 11 32 13 30 21 20 25 7 25-10 25-21 14-22-2Z"
          fill="#35a35b"
          {...ink}
          strokeWidth="3"
        />
        <path
          d="M10 13C18 15 27 15 32 13 30 21 20 25 7 25 1 25-4 23-9 20-2 21 7 20 10 13Z"
          fill="#c8eeb0"
        />
        <path d="M8 7C18 9 30 8 37 4 36 15 26 20 17 19 10 18 7 13 8 7Z" fill="#7a1626" />
        <path d="M11 7.500 14 14 17 8.500ZM28 7.500 31 13 34 6Z" fill="#ffffff" />
        <ellipse cx="0" cy="-6" rx="4.500" ry="5.500" fill="#ffffff" />
        <ellipse cx="16" cy="-8" rx="4" ry="5" fill="#ffffff" />
        <circle cx="2" cy="-5" r="2" fill="#1b1230" />
        <circle cx="18" cy="-7" r="2" fill="#1b1230" />
        <path d="M-7-15 6-11M11-14 22-15" fill="none" {...ink} strokeWidth="3.500" />
      </g>
      <g transform="translate(306 124) scale(-2.15 2.15)">
        <path
          d="M-21-14C-27-33-10-36-5-24ZM7-24C13-37 28-29 20-13Z"
          fill="#f08a24"
          {...ink}
          strokeWidth="3"
        />
        <path
          d="M-27 2C-28-18-14-27 1-27 18-27 28-16 28 0 28 9 24 15 20 20 12 27-8 28-17 21-23 16-27 10-27 2Z"
          fill="#f5952e"
          {...ink}
          strokeWidth="3"
        />
        <path
          d="M-27 5C-20 8-14 10-9 17L-13 23C-22 19-27 13-27 5ZM3 9C6 3 27 2 28 6 28 15 22 24 10 25 2 25-1 15 3 9Z"
          fill="#fff6e8"
        />
        <path
          d="M-6-27-2-15 0-27ZM5-27 6-17 11-26ZM-27-6-15-4-26 1ZM-24-15-13-11-19-20Z"
          fill="#1b1230"
        />
        <path d="M14 5H25C25 10 21 12 19 12 17 12 14 9 14 5Z" fill="#e2556b" />
        <path d="M7 14C14 17 21 16 25 13 25 21 19 25 14 25 9 24 7 19 7 14Z" fill="#7a1626" />
        <path d="M9 14.500 12 21 14.500 15.800ZM19 15.500 22 21 24 13.700Z" fill="#ffffff" />
        <ellipse cx="1" cy="-3" rx="4.500" ry="5.500" fill="#ffffff" />
        <ellipse cx="18" cy="-3" rx="4" ry="5" fill="#ffffff" />
        <circle cx="3" cy="-2" r="2" fill="#1b1230" />
        <circle cx="19" cy="-2" r="2" fill="#1b1230" />
        <path d="M-6-12 6-8M13-8 23-12" fill="none" {...ink} strokeWidth="3.500" />
      </g>
      <path
        d="M200 176 212 200 236 184 230 212 260 216 234 230 248 256 220 244 208 274 194 246 166 260 176 232 146 224 174 212 162 186 190 200Z"
        fill="#ffffff"
        {...ink}
      />
      <g {...ink}>
        <path d="M-10 236 118 214 130 250-10 290Z" fill="#2b4fb8" />
        <path d="M112 208 132 206 142 252 122 256Z" fill="#ffd75e" />
        <rect x="132" y="198" width="66" height="58" rx="20" fill="#35a35b" />
        <path d="M410 236 288 214 276 250 410 290Z" fill="#f8f2e6" />
        <path d="M294 208 274 206 264 252 284 256Z" fill="#2a2540" />
        <rect x="208" y="198" width="66" height="58" rx="20" fill="#f5952e" />
      </g>
      <path
        d="M172 200V222M184 202V222M234 200V222M222 202V222"
        fill="none"
        stroke="#1b1230"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}

function LotoArt() {
  const cell = 34;
  const filled = ["01101", "10110", "11011"];
  const beads = [2, 5, 9, 13, 14];
  return (
    <>
      <path d="M0 0H400V300H0Z" fill="#f7a72b" />
      {Array.from({ length: 12 }, (_, index) => (
        <path
          key={index}
          d="M200 130 640 80V180Z"
          fill="#f07d1c"
          transform={`rotate(${index * 30} 200 130)`}
        />
      ))}
      <path d="M0 0H62C70 90 44 190 0 250ZM400 0H338C330 90 356 190 400 250Z" fill="#b3191a" />
      <path d="M22 0H36C42 90 26 170 10 236ZM378 0H364C358 90 374 170 390 236Z" fill="#dc3a2c" />
      <g fill="none" stroke="#7a3f0c" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
        <path d="M112 100V150Q116 196 158 208H242Q284 196 288 150V100" />
      </g>
      <circle cx="200" cy="100" r="84" fill="#7d2308" opacity="0.4" />
      {(
        [
          [158, 122, "#2f7fd0"],
          [196, 140, "#e8443a"],
          [238, 124, "#58a83c"],
          [176, 90, "#ffd23c"],
          [222, 84, "#b14fc0"],
          [146, 80, "#1f9d8c"],
          [254, 86, "#e0578f"],
          [202, 50, "#f0f0f0"],
        ] as const
      ).map(([x, y, color]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="21" fill={color} stroke="#3a1206" strokeWidth="3" />
          <circle cx={x} cy={y} r="11" fill="#fffaf0" />
        </g>
      ))}
      <g fill="none" stroke="#ffe08a" strokeWidth="4">
        <circle cx="200" cy="100" r="84" strokeWidth="7" />
        <ellipse cx="200" cy="100" rx="54" ry="84" />
        <ellipse cx="200" cy="100" rx="18" ry="84" />
        <path d="M118 80H282M118 122H282" />
      </g>
      <g transform="rotate(-5 200 240)">
        <path d="M106 178H294V302H106Z" fill="#fffdf5" stroke="#8a1c18" strokeWidth="6" />
        {filled.flatMap((row, y) =>
          [...row].map((mark, x) => {
            const index = y * 5 + x;
            const [left, top] = [115 + x * cell, 187 + y * cell];
            return (
              <g key={index}>
                <path
                  d={`M${left} ${top}h${cell}v${cell}h-${cell}z`}
                  fill={mark === "1" ? "#fffdf5" : "#d8433a"}
                  stroke="#d8433a"
                  strokeWidth="2"
                />
                {mark === "1" && beads.includes(index) && (
                  <circle cx={left + 17} cy={top + 17} r="12" fill="#1d57b8" />
                )}
                {mark === "1" && !beads.includes(index) && (
                  <path
                    d={`M${left + 12} ${top + 11}h10l-6 14`}
                    fill="none"
                    stroke="#3a1206"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            );
          }),
        )}
      </g>
    </>
  );
}

function BauCuaArt() {
  return (
    <>
      <path d="M0 0H400V300H0Z" fill="#0f7a6b" />
      <circle cx="200" cy="150" r="190" fill="#1ba08a" opacity="0.55" />
      <g transform="rotate(-6 200 150)">
        <path d="M58 26H342V276H58Z" fill="#7a1210" />
        <path d="M64 32H336V270H64Z" fill="#c4281f" />
        <path d="M70 38H330V264H70Z" fill="none" stroke="#ffd257" strokeWidth="3" />
        {[3, 4, 5, 0].map((cell, index) => {
          const x = 80 + (index % 2) * 124;
          const y = 48 + Math.floor(index / 2) * 106;
          return (
            <g key={cell}>
              <path
                d={`M${x} ${y}h116v100h-116z`}
                fill="#f9edcf"
                stroke="#7a1210"
                strokeWidth="3"
              />
              <svg x={x + 13} y={y + 6} width="90" height="88">
                <SymbolArt cell={cell} />
              </svg>
            </g>
          );
        })}
      </g>
      <g transform="translate(334 254) scale(0.8)">
        <circle r="46" fill="#e9a91c" stroke="#8a5208" strokeWidth="6" />
        <circle r="33" fill="#ffd257" stroke="#b87a10" strokeWidth="3" />
        <path d="M-12-12h24v24h-24z" fill="#7a3a0a" />
      </g>
      <g transform="translate(66 60)">
        <circle r="34" fill="#e9a91c" stroke="#8a5208" strokeWidth="5" />
        <circle r="24" fill="#ffd257" stroke="#b87a10" strokeWidth="3" />
        <path d="M-9-9h18v18h-18z" fill="#7a3a0a" />
      </g>
    </>
  );
}

/** Người bịt mắt vung gậy, niêu đất vỡ tung ra xu vàng. */
function ClaypotArt() {
  const shards = [
    [232, 58, 20],
    [304, 74, -30],
    [318, 136, 60],
    [216, 128, -50],
    [286, 176, 15],
  ] as const;
  const coins = [
    [252, 44, 13],
    [282, 32, 11],
    [330, 100, 12],
    [250, 160, 13],
    [306, 196, 11],
    [206, 82, 10],
  ] as const;
  return (
    <>
      <path d="M0 0H400V300H0Z" fill="#c4477a" />
      <path d="M0 150H400V300H0Z" fill="#e8745c" />
      <circle cx="268" cy="118" r="150" fill="#ffb463" opacity="0.55" />
      <circle cx="268" cy="118" r="98" fill="#ffd98a" opacity="0.7" />
      <path d="M0 240H400V300H0Z" fill="#9c4a35" />
      <path
        d="M0 268H400M90 240L60 300M190 240V300M290 240L320 300"
        stroke="#c66d50"
        strokeWidth="4"
      />
      <path d="M0 26Q200 50 400 20" fill="none" stroke="#7a4a1e" strokeWidth="7" />
      <path d="M268 38V72" stroke="#f0dfae" strokeWidth="5" />
      {[24, 78, 132, 186, 330, 380].map((x, index) => (
        <path
          key={x}
          d={`M${x - 15} 34h30l-15 34z`}
          fill={["#f7b500", "#1f9d61", "#2f7de0", "#fff3d6", "#1f9d61", "#f7b500"][index]}
        />
      ))}
      <path
        d="M268 58L282 92L318 78L304 112L342 126L304 140L316 176L280 160L262 194L250 158L212 170L230 136L194 120L232 110L220 74L256 92Z"
        fill="#fffdf0"
      />
      {shards.map(([x, y, turn]) => (
        <path
          key={x}
          d="M-20 8Q-4-22 20-8L12 14Q-2 4-20 8Z"
          transform={`translate(${x} ${y}) rotate(${turn}) scale(1.15)`}
          fill="#b8562f"
          stroke="#7c3015"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      ))}
      {coins.map(([x, y, r]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r={r} fill="#ffcf3d" stroke="#a86a08" strokeWidth="4" />
          <path d="M-3.5-3.5h7v7h-7z" fill="#a86a08" />
        </g>
      ))}
      <path d="M150 176L262 116" stroke="#7a4a1e" strokeWidth="19" strokeLinecap="round" />
      <path d="M150 176L262 116" stroke="#dba84e" strokeWidth="11" strokeLinecap="round" />
      <path
        d="M92 292Q80 214 122 200Q168 214 158 292Z"
        fill="#1f7f8f"
        stroke="#0f4652"
        strokeWidth="5"
      />
      <path d="M88 250Q124 264 160 250L161 266Q124 280 87 266Z" fill="#ffcf3d" />
      <path
        d="M110 222Q138 214 158 178"
        fill="none"
        stroke="#0f4652"
        strokeWidth="31"
        strokeLinecap="round"
      />
      <path
        d="M110 222Q138 214 158 178"
        fill="none"
        stroke="#1f7f8f"
        strokeWidth="22"
        strokeLinecap="round"
      />
      <circle cx="160" cy="173" r="14" fill="#f6c79b" stroke="#8a4a2c" strokeWidth="4" />
      <circle cx="118" cy="146" r="52" fill="#f6c79b" stroke="#8a4a2c" strokeWidth="5" />
      <path d="M66 138Q66 90 118 90Q168 92 170 134Q130 110 66 138Z" fill="#2c2027" />
      <path d="M52 150L26 176L44 178L38 200L66 164Z" fill="#a80f1c" />
      <path
        d="M65 128Q118 146 171 126V152Q118 172 65 154Z"
        fill="#e0202c"
        stroke="#8e0c17"
        strokeWidth="4"
      />
      <path d="M112 176Q132 190 148 172Q142 194 126 192Q114 190 112 176Z" fill="#8e1a1a" />
    </>
  );
}

function PropHuntArt() {
  return (
    <g strokeLinejoin="round">
      <ellipse cx="194" cy="256" rx="148" ry="18" fill="#034451" />
      <path
        d="M55 214Q14 130 102 190Q42 88 160 151M313 233Q388 206 337 190Q385 104 289 183"
        fill="#76cc54"
      />
      <g transform="rotate(-8 175 173)" stroke="#582d29" strokeWidth="7">
        <rect x="89" y="121" width="160" height="126" rx="7" fill="#c77131" />
        <path d="M92 136H245M92 230H245M95 202L246 202" stroke="#ffbf57" strokeWidth="19" />
        <path d="M88 146H248V185H88Z" fill="#2c2033" />
        {[141, 185].map((i) => (
          <g key={i} stroke="none">
            <ellipse cx={i} cy="164" rx="20" ry="25" fill="white" />
            <ellipse cx={i + 7} cy="162" rx="10" ry="15" fill="#211931" />
            <circle cx={i + 10} cy="156" r="4" fill="white" />
          </g>
        ))}
        <path d="M83 115L244 96L251 121L85 144Z" fill="#ffcd62" />
      </g>
      <g transform="rotate(35 267 107)">
        <rect
          x="252"
          y="154"
          width="30"
          height="97"
          rx="13"
          fill="#ff7146"
          stroke="#432a39"
          strokeWidth="8"
        />
        <circle
          cx="267"
          cy="105"
          r="59"
          fill="#7ce7e6"
          fillOpacity=".83"
          stroke="#27304e"
          strokeWidth="16"
        />
        <circle cx="267" cy="105" r="61" fill="none" stroke="#ffdb67" strokeWidth="8" />
        <path
          d="M231 102Q231 77 258 70"
          fill="none"
          stroke="white"
          strokeWidth="10"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M87 86L66 59M110 73L107 40M64 106L38 95"
        stroke="#ffea78"
        strokeWidth="10"
        strokeLinecap="round"
      />
    </g>
  );
}

function ZombieArt() {
  return (
    <g strokeLinejoin="round">
      <circle cx="212" cy="142" r="123" fill="#ffc561" />
      <path
        d="M0 200V90H34V135H55V74H81V118H108V196H292V109H320V79H360V124H400V300H0Z"
        fill="#281f42"
      />
      <path
        d="M45 300L95 212L192 174L298 207L352 300"
        fill="#8558bc"
        stroke="#191835"
        strokeWidth="10"
      />
      <g transform="rotate(9 200 148)" stroke="#1d2334" strokeWidth="8">
        <path d="M107 68L246 51L283 84L298 170L265 222L153 231L108 191Z" fill="#91d358" />
        <path
          d="M104 121L90 64L131 75L117 41L184 50L215 22L235 48L279 36L290 99L239 80L214 106L175 80Z"
          fill="#204344"
        />
        <path d="M143 117L194 139Q158 188 143 117M267 109L217 139Q268 178 267 109" fill="#ff435e" />
        <path d="M158 203L163 172L247 165L254 198Z" fill="#392334" />
        <path d="M175 173V186H189V172M222 198V184H236V197" fill="#fff0c2" strokeWidth="4" />
      </g>
      {[0, 1].map((i) => (
        <g
          key={i}
          transform={i ? "translate(400 0) scale(-1 1)" : ""}
          fill="#9bdb69"
          stroke="#1b2036"
          strokeWidth="7"
        >
          <path d="M70 290L42 210L54 169L75 175L82 205L113 156L135 173L122 215L153 208L166 232L127 280Z" />
          <path d="M65 245L90 220L117 237" fill="none" />
        </g>
      ))}
      <path d="M0 260L400 238V300H0Z" fill="#151b30" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${40 * i} ${-i * 2})`}
          d="M0 272H24L5 300H-19Z"
          fill="#fdb338"
        />
      ))}
    </g>
  );
}

function FishingArt() {
  return (
    <g>
      <path fill="#35cdd1" d="M0 0H400V130Q300 178 200 130T0 130Z" />
      <path fill="#ffc76a" d="M0 0H400V76Q310 98 210 75T0 68Z" />
      <circle cx="120" cy="51" r="42" fill="#fff0b2" />
      <path fill="#065a89" d="M0 218Q90 176 202 225T400 216V300H0Z" />
      <path d="M310 0Q309 57 271 80T255 143" fill="none" stroke="white" strokeWidth="5" />
      <g transform="rotate(-28 202 155)" stroke="#133457" strokeWidth="8" strokeLinejoin="round">
        <path
          d="M130 155Q80 94 55 107L68 153L54 191Q88 208 130 155M147 117Q151 60 210 74L229 108M140 192L190 233L206 179"
          fill="#ff743e"
        />
        <path d="M108 153C170 54 302 81 304 149C294 220 186 244 108 153Z" fill="#ff9e27" />
        <path
          d="M165 110Q148 153 177 197L202 206Q176 147 200 98ZM225 94Q203 156 250 204L271 191Q234 148 251 98Z"
          fill="#fff5dc"
          strokeWidth="5"
        />
        <circle cx="273" cy="137" r="17" fill="#ffffff" />
        <circle cx="278" cy="137" r="6" fill="#133457" />
        <path d="M212 168Q160 146 169 174T212 168" fill="#f76a34" strokeWidth="5" />
      </g>
      <g fill="none" stroke="#b3fffc" strokeWidth="5">
        <circle cx="311" cy="191" r="11" />
        <circle cx="330" cy="155" r="6" />
        <circle cx="84" cy="123" r="10" />
      </g>
      <path d="M41 257Q111 230 172 256T333 241" stroke="#46e6ec" strokeWidth="10" fill="none" />
    </g>
  );
}
function ArcheryArt() {
  return (
    <g>
      <path fill="#ffb55d" d="M0 0H400V300H0Z" />
      <circle cx="278" cy="89" r="72" fill="#fff3aa" />
      <path fill="#dc6e3c" d="M0 169L64 81L130 154L232 47L400 191V300H0Z" />
      <path fill="#672c3c" d="M0 192Q122 164 211 204T400 182V300H0Z" />
      <path stroke="#371f36" strokeWidth="21" d="M180 151L110 308M190 151L260 308" />
      {["#432636", "#fff4d8", "#242f4d", "#45c9fc", "#ed5145", "#ffd853"].map((fill, i) => (
        <circle key={fill} cx="181" cy="154" r={112 - i * 18} fill={fill} />
      ))}
      <path stroke="#271f39" strokeWidth="13" strokeLinecap="round" d="M182 154L343 37" />
      <path stroke="#ffbd63" strokeWidth="5" d="M181 152L343 35" />
      <path
        fill="#11cbbd"
        stroke="#20283b"
        strokeWidth="5"
        d="M281 81L282 54L336 14L334 42L360 50L306 88Z"
      />
      <path fill="#fff" d="M71 20L76 38L92 43L76 48L71 66L65 48L49 43L65 38Z" />
    </g>
  );
}
function BlocksArt() {
  const tiles = ["...44..", "...4...", ".......", ".2...55", "22.6.55", "2116633", "7776883"];
  const colors = [
    "",
    "#35e4ee",
    "#ff6e66",
    "#5edc7d",
    "#ffcf44",
    "#ee70b2",
    "#9e8fff",
    "#5a9cfc",
    "#f98833",
  ];
  return (
    <g>
      <path fill="#191840" d="M0 0H400V300H0Z" />
      <circle cx="80" cy="85" r="51" fill="#544298" />
      <ellipse
        cx="80"
        cy="85"
        rx="73"
        ry="12"
        transform="rotate(-30 80 85)"
        fill="#c9abff"
        opacity=".55"
      />
      {tiles.map((row, y) =>
        [...row].map((v, x) =>
          v === "." ? null : (
            <g
              key={x + "-" + y}
              transform={"translate(" + (67 + x * 38) + " " + (23 + y * 38) + ")"}
            >
              <rect width="36" height="36" rx="6" fill={colors[Number(v)]} />
              <path d="M4 4H32L25 11H11Z" fill="#fff" opacity=".7" />
              <path d="M4 32L11 24H24L32 6V32Z" fill="#110c45" opacity=".32" />
            </g>
          ),
        ),
      )}
      <path
        d="M195 76V132M228 74V117"
        stroke="#ffe67d"
        opacity=".6"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M314 24L320 47L340 54L320 61L314 84L307 61L287 54L307 47Z" fill="#fff" />
    </g>
  );
}
