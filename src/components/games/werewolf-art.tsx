import type { ReactNode } from "react";
import type { Role } from "@/games/werewolf/logic";
import { cn } from "@/lib/cn";

/** Tranh Ma Sói. Chỉ dùng component hàm thường, không `<text>`: `WolfHead` còn được vẽ vào ảnh chia sẻ. */

const INK = "#1b1626";

function Mirror({ width, children }: { width: number; children: ReactNode }) {
  return (
    <>
      {children}
      <g transform={`matrix(-1 0 0 1 ${width} 0)`}>{children}</g>
    </>
  );
}

/** Đầu sói nhìn thẳng, khung 200 × 200. Hàm dưới tách riêng (`className="jaw"`) để há miệng được. */
export function WolfHead({ open = false }: { open?: boolean }) {
  return (
    <g>
      <g className="jaw" transform={open ? "translate(0 22)" : undefined}>
        <path d="M66 132C70 174 86 192 100 192S130 174 134 132Z" fill="#2c3044" />
        <path d="M74 134C78 166 90 180 100 180S122 166 126 134Z" fill="#8e1524" />
        <path
          d="M88 156C92 150 108 150 112 156 112 170 106 176 100 176S88 170 88 156Z"
          fill="#e4576b"
        />
        <path d="M76 150l5-16 7 19zM124 150l-5-16-7 19z" fill="#fffdf6" />
      </g>
      <Mirror width={200}>
        <path d="M38 88 24 10 84 48Z" fill="#3b4057" />
        <path d="M42 70 36 30 68 50Z" fill="#c4788a" />
        <path d="M36 84 8 106l20 4-14 20 24-2-4 20 26-14Z" fill="#3b4057" />
      </Mirror>
      <path
        d="M100 34C136 34 164 58 166 92 166 118 146 134 132 148 120 156 110 158 100 158S80 156 68 148C54 134 34 118 34 92 36 58 64 34 100 34Z"
        fill="#565d7a"
      />
      <path d="M100 34 88 62 100 84 112 62Z" fill="#3b4057" />
      <Mirror width={200}>
        <path d="M100 96C84 92 72 104 66 122c-2 12 4 24 14 28 8 4 14 4 20 0Z" fill="#a9b1c9" />
        <path d="M46 84 88 100C84 112 56 112 46 84Z" fill="#ffd23c" />
        <path d="M42 78 92 98" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <circle cx="70" cy="100" r="4.500" fill={INK} />
        <path d="M74 146 82 176 91 150Z" fill="#fffdf6" />
        <path d="M92 151 96 163 100 151Z" fill="#fffdf6" />
      </Mirror>
      <path d="M84 110C88 102 112 102 116 110 116 120 106 128 100 128S84 120 84 110Z" fill={INK} />
      <path
        d="M100 128V140M100 140C94 150 82 152 72 146M100 140C106 150 118 152 128 146"
        fill="none"
        stroke={INK}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Sói lao tới, nhìn ngang sang phải, khung 200 × 110. */
export function LeapingWolf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 110" className={className} aria-hidden="true">
      <path
        d="M4 40C22 38 36 42 52 46 76 32 108 30 130 36L138 16 148 30 158 14 162 34C174 36 184 42 197 47 199 54 192 58 184 58L170 57 184 64C176 70 162 70 154 66 152 72 148 75 144 77 156 84 170 86 190 84L194 92C168 100 144 94 128 80 110 84 94 82 80 76 68 88 52 96 28 104L20 98C38 86 48 76 54 62 36 62 16 54 4 40Z"
        fill="#23273a"
      />
      <path
        d="M130 36C116 42 110 60 128 80 118 82 108 82 100 80 96 62 104 44 130 36Z"
        fill="#3b4159"
      />
      <path d="M160 40 174 45 162 47Z" fill="#ffd23c" />
      <path d="M176 58l2 6 3-6zM184 58l2 5 3-5z" fill="#fffdf6" />
    </svg>
  );
}

/** Sói ngồi tru trăng, khung 100 × 120. */
export function HowlingWolf() {
  return (
    <path
      d="M30 118C24 92 28 72 44 58 50 50 51 42 50 34L42 26 54 24 58 14 66 20 84 2 87 8 78 28C78 42 74 52 72 62 76 82 76 100 80 118H66L60 92 54 118ZM32 118C16 120 6 110 4 98 14 106 24 104 32 98Z"
      fill="currentColor"
    />
  );
}

/** Ba vết cào, khung 100 × 100. */
export function Claws({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("claws", className)} aria-hidden="true">
      {[0, 24, 48].map((x) => (
        <path
          key={x}
          pathLength={1}
          d={`M${42 + x} 6C${34 + x} 34 ${20 + x} 62 ${4 + x} 92 ${12 + x} 62 ${22 + x} 32 ${42 + x} 6Z`}
          fill="#d3121f"
          stroke="#5c0410"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

const SKIN = "#f3c79f";

function Bust({ shirt, children }: { shirt: string; children?: ReactNode }) {
  return (
    <>
      <path d="M12 120C14 92 34 84 60 84S106 92 108 120Z" fill={shirt} />
      <path d="M50 72H70V88C66 94 54 94 50 88Z" fill="#dba57a" />
      {children}
      <path d="M36 50C36 32 46 26 60 26S84 32 84 50C84 70 72 82 60 82S36 70 36 50Z" fill={SKIN} />
    </>
  );
}

function Face({ mouth = "M52 68q8 6 16 0" }: { mouth?: string }) {
  return (
    <>
      <Mirror width={120}>
        <circle cx="50" cy="54" r="3.400" fill={INK} />
        <circle cx="44" cy="63" r="4" fill="#ee9c80" />
      </Mirror>
      <path
        d="M60 56l-3 7h5"
        fill="none"
        stroke="#c98c62"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={mouth} fill="none" stroke={INK} strokeWidth="2.600" strokeLinecap="round" />
    </>
  );
}

/** Chân dung từng vai, khung 120 × 120, và màu nền lá bài. */
export const ROLE_LOOKS: Record<Role, { color: string; art: ReactNode }> = {
  wolf: {
    color: "#8f1f2d",
    art: (
      <g transform="translate(5 8) scale(.55)">
        <WolfHead />
      </g>
    ),
  },
  seer: {
    color: "#5b3fa0",
    art: (
      <>
        <path d="M22 120C14 60 26 12 60 10S106 60 98 120Z" fill="#2f1f63" />
        <Bust shirt="#46309a" />
        <path
          d="M34 56C30 26 46 18 60 18S90 26 86 56C80 40 72 36 60 36S40 40 34 56Z"
          fill="#7c5bd0"
        />
        <path
          d="M60 22l2.500 5 5.500.800-4 3.800 1 5.400-5-2.600-5 2.600 1-5.400-4-3.800 5.500-.800z"
          fill="#ffd85a"
        />
        <Face mouth="M54 69h12" />
        <circle cx="60" cy="101" r="17" fill="#8fe3f5" />
        <circle cx="60" cy="101" r="17" fill="none" stroke="#d9f8ff" strokeWidth="2.500" />
        <path
          d="M50 97c2-6 7-8 11-8"
          fill="none"
          stroke="#fff"
          strokeWidth="3.500"
          strokeLinecap="round"
        />
        <path d="M44 114h32l4 6H40z" fill="#e0a83a" />
      </>
    ),
  },
  guard: {
    color: "#2563a8",
    art: (
      <>
        <Bust shirt="#7d8aa3" />
        <Face mouth="M53 69h14" />
        <path d="M32 58C30 28 44 16 60 16S90 28 88 58L80 62V46H40V62Z" fill="#a9b6cc" />
        <path d="M56 16h8v40h-8z" fill="#8391ab" />
        <path d="M60 16C52 2 70-2 84 6 74 8 68 12 64 18Z" fill="#d8342c" />
        <path d="M60 82 86 90V104C86 116 72 124 60 128 48 124 34 116 34 104V90Z" fill="#f4c542" />
        <path d="M60 88 80 94V104C80 112 70 118 60 122Z" fill="#d79a1e" />
      </>
    ),
  },
  witch: {
    color: "#2f7d4f",
    art: (
      <>
        <path d="M30 50C24 74 22 92 26 104H94C98 92 96 74 90 50Z" fill="#c4562b" />
        <Bust shirt="#33264d" />
        <path
          d="M36 48C44 36 54 34 62 34 72 34 80 38 84 48 74 42 66 44 58 42 50 44 42 44 36 48Z"
          fill="#c4562b"
        />
        <Face />
        <path d="M8 42C28 30 92 30 112 42 92 48 28 48 8 42Z" fill="#241a3a" />
        <path d="M32 38 52 4C60-2 74 4 80 12L70 12 88 38C72 34 48 34 32 38Z" fill="#3b2b5e" />
        <path d="M31 38C48 33 72 33 89 38L86 31C70 27 50 27 35 31Z" fill="#9ade5b" />
        <path
          d="M80 84h12v8c8 4 11 10 11 16 0 8-7 12-17 12s-17-4-17-12c0-6 3-12 11-16z"
          fill="#d8f7e4"
        />
        <path d="M71 106h30c1 8-5 12-15 12s-16-4-15-12z" fill="#5fd35a" />
        <path d="M79 80h14v6H79z" fill="#a8743f" />
      </>
    ),
  },
  hunter: {
    color: "#9a5a1d",
    art: (
      <>
        <path d="M94 120 106 22l8 1-8 97z" fill="#4a4f5c" />
        <path d="M90 120l4-34 12 2-2 32z" fill="#7a4520" />
        <Bust shirt="#4c6b2f" />
        <Face mouth="M56 74h8" />
        <path
          d="M42 66C48 60 56 62 60 66 64 62 72 60 78 66 72 73 64 72 60 69 56 72 48 73 42 66Z"
          fill="#6b3d1c"
        />
        <path d="M14 42C34 32 86 32 106 42 88 50 32 50 14 42Z" fill="#37501f" />
        <path d="M34 40C34 20 46 12 60 16 74 12 86 20 86 40 70 35 50 35 34 40Z" fill="#54762f" />
        <path d="M80 34C84 18 94 8 104 6 104 18 96 30 84 38Z" fill="#e4572e" />
      </>
    ),
  },
  jester: {
    color: "#c23b86",
    art: (
      <>
        <Bust shirt="#f2b632" />
        <path d="M60 84C80 84 106 92 108 120H60Z" fill="#2a9a8c" />
        <Face mouth="M46 65q14 16 28 0" />
        <path d="M60 40C50 36 40 40 35 52 20 52 10 42 10 26 22 12 48 8 60 24Z" fill="#2a9a8c" />
        <path d="M60 40C70 36 80 40 85 52 100 52 110 42 110 26 98 12 72 8 60 24Z" fill="#f2b632" />
        <Mirror width={120}>
          <circle cx="11" cy="32" r="6.500" fill="#ffe27a" />
          <circle cx="11" cy="34" r="2" fill={INK} />
        </Mirror>
        <path d="M26 88 40 104 52 88 60 106 68 88 80 104 94 88C84 82 36 82 26 88Z" fill="#fff4e0" />
      </>
    ),
  },
  villager: {
    color: "#4f7f3a",
    art: (
      <>
        <path d="M34 60C28 34 44 22 60 22S92 34 86 60Z" fill="#7a4a24" />
        <Bust shirt="#c4673a" />
        <path d="M34 90 46 120H74L86 90 74 86V104H46V86Z" fill="#3f63a0" />
        <Face />
        <path d="M6 44C26 32 94 32 114 44 94 54 26 54 6 44Z" fill="#dca94a" />
        <path d="M34 42C34 20 46 14 60 14S86 20 86 42C70 38 50 38 34 42Z" fill="#efc468" />
        <path d="M34 42C50 37 70 37 86 42V35C70 31 50 31 34 35Z" fill="#b5452f" />
      </>
    ),
  },
};

export function RoleArt({ role, className }: { role: Role; className?: string }) {
  const { color, art } = ROLE_LOOKS[role];
  return (
    <svg
      viewBox="0 0 120 120"
      style={{ background: color }}
      className={cn("block flex-none", className)}
      aria-hidden="true"
    >
      {art}
    </svg>
  );
}

function House({ x, y, size, roof }: { x: number; y: number; size: number; roof: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M54 6h10v22H54z" fill="#4a3a48" />
      <path d="M4 40H76V90H4Z" fill="#8c6a58" />
      <path d="M4 40H40V90H4Z" fill="#a27c66" />
      <path d="M-6 44 40 4 86 44Z" fill={roof} />
      <path d="M-6 44 40 4 46 9 6 44Z" fill="#fff" opacity=".12" />
      <path d="M32 62H48V90H32Z" fill="#4a2f26" />
      <g className="window">
        <path d="M10 54H24V68H10ZM56 54H70V68H56Z" />
        <path d="M34 22a6 6 0 0 1 12 0v8H34z" />
      </g>
    </g>
  );
}

function Pine({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M-4 100V88H-30L-12 62H-22L-6 38H-14L0 6 14 38H6L22 62H12L30 88H4V100Z"
    />
  );
}

const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 197 + 31) % 800,
  y: (i * 83 + 17) % 230,
  r: 0.8 + ((i * 7) % 5) * 0.35,
}));

/** Khung cảnh làng 800 × 600. Ngày và đêm nằm chồng lên nhau, CSS đổi độ mờ theo `data-time`. */
export function VillageScene() {
  return (
    <svg
      viewBox="0 0 800 600"
      preserveAspectRatio="xMidYMid slice"
      className="ww-scene"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ww-night" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1030" />
          <stop offset=".6" stopColor="#2b2a63" />
          <stop offset="1" stopColor="#5a3f7d" />
        </linearGradient>
        <linearGradient id="ww-day" x2="0" y2="1">
          <stop offset="0" stopColor="#58b4ea" />
          <stop offset=".6" stopColor="#b7e3f3" />
          <stop offset="1" stopColor="#ffe9c0" />
        </linearGradient>
        <radialGradient id="ww-glow">
          <stop offset="0" stopColor="#ffb347" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="800" height="300" fill="url(#ww-day)" />
      <g className="ww-sun">
        <circle cx="510" cy="92" r="62" fill="#fff3b8" opacity=".5" />
        <circle cx="510" cy="92" r="42" fill="#ffd94a" />
      </g>
      <g className="ww-cloud" fill="#fff">
        <path d="M90 96a22 22 0 0 1 40-14 30 30 0 0 1 54 6 20 20 0 0 1 4 38H96a16 16 0 0 1-6-30z" />
        <path d="M430 60a16 16 0 0 1 30-10 22 22 0 0 1 40 4 14 14 0 0 1 2 28h-66a12 12 0 0 1-6-22z" />
      </g>
      <g className="ww-dark">
        <rect width="800" height="300" fill="url(#ww-night)" />
        {STARS.map(({ x, y, r }) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#fff" className="star" />
        ))}
      </g>
      <g className="ww-moon">
        <circle cx="500" cy="100" r="84" className="halo" opacity=".18" />
        <circle cx="500" cy="100" r="56" className="disc" />
        <g opacity=".14">
          <circle cx="482" cy="84" r="12" />
          <circle cx="518" cy="112" r="17" />
          <circle cx="492" cy="128" r="7" />
        </g>
      </g>
      <path
        className="ww-far"
        d="M0 240C90 180 170 214 250 196 330 160 420 210 500 190 590 160 700 190 800 170V340H0Z"
      />
      <g className="ww-howler" transform="translate(456 92) scale(.86)">
        <HowlingWolf />
      </g>
      <g className="ww-trees">
        <Pine x={28} y={132} size={1.5} />
        <Pine x={84} y={160} size={1.15} />
        <Pine x={300} y={158} size={1.1} />
        <Pine x={478} y={166} size={1.05} />
        <Pine x={716} y={150} size={1.3} />
        <Pine x={776} y={128} size={1.55} />
      </g>
      <House x={116} y={176} size={1.12} roof="#a0432f" />
      <House x={222} y={196} size={0.9} roof="#3f6a8a" />
      <House x={344} y={180} size={1.05} roof="#7b4a86" />
      <House x={520} y={196} size={0.92} roof="#a0432f" />
      <House x={612} y={178} size={1.1} roof="#3d7a5b" />
      <path className="ww-ground" d="M0 274C200 252 600 252 800 274V600H0Z" />
      <ellipse className="ww-square" cx="400" cy="440" rx="370" ry="150" />
      <ellipse className="ww-firelight" cx="400" cy="400" rx="330" ry="190" fill="url(#ww-glow)" />
    </svg>
  );
}

/** Đống lửa giữa làng, khung 120 × 120. */
export function Campfire() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="60" cy="104" rx="46" ry="11" fill="#00000050" />
      <g className="flame">
        <path
          d="M60 6C70 30 94 44 92 72 90 94 76 104 60 104S30 94 28 72C27 56 40 50 42 34 50 40 52 46 52 52 60 40 62 24 60 6Z"
          fill="#f2542d"
        />
        <path
          d="M61 34C67 50 82 58 80 78 78 94 70 102 60 102S41 94 40 80C40 68 50 64 50 54 56 58 58 62 58 66 62 58 63 46 61 34Z"
          fill="#ff9f2e"
        />
        <path
          d="M60 62C64 72 72 76 71 86 70 96 66 101 60 101S50 96 49 88C49 80 58 74 60 62Z"
          fill="#ffe27a"
        />
      </g>
      <path d="M20 98 96 84l3 10-76 14z" fill="#6b3f22" />
      <path d="M100 98 24 84l-3 10 76 14z" fill="#8a5530" />
    </svg>
  );
}

/** Bia mộ, khung 64 × 72. */
export function Tombstone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden="true">
      <ellipse cx="32" cy="66" rx="30" ry="6" fill="#00000045" />
      <path d="M10 66V28C10 12 20 4 32 4S54 12 54 28V66Z" fill="#a7aebc" />
      <path d="M10 66V28C10 12 20 4 32 4 22 10 18 18 18 30V66Z" fill="#c9ced8" />
      <path d="M32 18V44M23 27H41" stroke="#5c6475" strokeWidth="5" strokeLinecap="round" />
      <path d="M4 68c4-8 8-4 10-10 3 5 5 4 6 10zM44 68c2-7 6-4 8-10 2 6 6 3 8 10z" fill="#4f8a3d" />
    </svg>
  );
}
