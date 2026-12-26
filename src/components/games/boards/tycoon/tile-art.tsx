import type { ReactNode } from "react";
import type { Group, LandId, StationId, Tile } from "@/games/tycoon/board";

export const GROUP_COLORS: Record<Group, string> = {
  north: "#8f5a37",
  mekong: "#4fbfdc",
  highland: "#d9589f",
  central: "#ef7f2a",
  capitals: "#7a4cc2",
  resort: "#f2c21f",
  wonder: "#23977a",
  metro: "#20407f",
};
export const STATION_COLOR = "#3b4657";

const LEAF = "#5da64a";
const DEEP = "#2f7a45";
const WATER = "#4db4cf";
const FOAM = "#e9f9fb";
const WOOD = "#7a4a26";
const INK = "#26323f";

const Pine = ({ x, y = 40, s = 1 }: { x: number; y?: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-1.5 0V-6H1.5V0Z" fill={WOOD} />
    <path d="M0 -26 7 -14H4L9 -5H-9L-4 -14H-7Z" fill={DEEP} />
  </g>
);
const Karst = ({ x, w, h, fill }: { x: number; w: number; h: number; fill: string }) => (
  <path
    d={`M${x} 34V${34 - h * 0.6}Q${x + w * 0.1} ${34 - h} ${x + w / 2} ${34 - h}T${x + w} ${34 - h * 0.5}V34Z`}
    fill={fill}
  />
);

/** Cảnh tiêu biểu của từng nơi, trong khung 64 × 42; đáy là mặt đất. */
const SCENERY: Record<LandId | StationId, ReactNode> = {
  // Thác Bản Giốc
  caoBang: (
    <>
      <path d="M2 42V17Q10 7 20 13 28 4 38 11 50 5 62 17V42Z" fill={DEEP} />
      <path d="M13 18H25V36H13ZM29 14H38V36H29ZM43 18H52V36H43Z" fill={FOAM} />
      <path d="M17 20V34M33 17V34M47 21V34" stroke={WATER} strokeWidth="1.6" />
      <path d="M2 34Q16 30 32 34T62 34V42H2Z" fill={WATER} />
      <path d="M10 36H28M36 37H54" stroke={FOAM} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  // Fansipan và ruộng bậc thang
  laoCai: (
    <>
      <path d="M14 28 34 2 56 28Z" fill="#7d93ad" />
      <path d="M34 2 27 11 32 13 36 10 41 12Z" fill="#fff" />
      <path d="M2 42V28Q20 16 36 26T62 24V42Z" fill="#d9b93a" />
      <path
        d="M2 32Q20 21 36 30T62 28M2 36.500Q20 26 36 34.500T62 33M2 41Q20 31 36 39T62 38"
        fill="none"
        stroke={LEAF}
        strokeWidth="2.6"
      />
    </>
  ),
  // Mũi Cà Mau: biểu tượng con thuyền giữa rừng đước
  caMau: (
    <>
      <path d="M0 36Q16 32 32 36T64 36V42H0Z" fill={WATER} />
      <path d="M33 2V30H12Q28 20 33 2Z" fill="#f4f0e4" />
      <path d="M36 8V30H52Q42 22 36 8Z" fill="#d9d2bd" />
      <path d="M8 31H56L48 40H17Z" fill="#c4452f" />
      <path d="M4 36Q-1 24 7 20 14 25 9 36ZM56 36Q52 25 59 19 67 26 61 36Z" fill={DEEP} />
    </>
  ),
  // Chợ nổi: ghe trái cây, cây bẹo treo hàng mẫu
  canTho: (
    <>
      <path d="M0 33Q16 29 32 33T64 33V42H0Z" fill={WATER} />
      <path d="M46 2V28" stroke={WOOD} strokeWidth="2" />
      <circle cx="46" cy="6" r="4" fill="#f2c21f" />
      <circle cx="46" cy="14" r="4" fill="#e2572b" />
      <g fill="#f29a1f">
        <circle cx="16" cy="25" r="5" />
        <circle cx="25" cy="25" r="5" />
        <circle cx="20.500" cy="18" r="5" />
      </g>
      <path d="M29 28Q29 17 36 17T43 28Z" fill={LEAF} />
      <path d="M2 24Q14 31 32 30T62 22Q58 39 46 39H18Q6 38 2 24Z" fill={WOOD} />
      <path d="M58 26 62 22 60 28Z" fill="#c4452f" />
    </>
  ),
  // Nhà rông
  giaLai: (
    <>
      <path d="M2 38H62V42H2Z" fill={LEAF} />
      <path d="M19 30V40M27 30V40M37 30V40M45 30V40" stroke={WOOD} strokeWidth="2.6" />
      <path d="M15 24H49V32H15Z" fill="#a9713d" />
      <path d="M28 26H36V32H28Z" fill="#5a3417" />
      <path d="M32 0Q38 18 54 26H10Q26 18 32 0Z" fill="#c9963f" />
      <path d="M32 0Q33 16 38 26H26Q31 16 32 0Z" fill="#e0b45c" />
    </>
  ),
  // Voi Buôn Đôn
  dakLak: (
    <>
      <path d="M2 38H62V42H2Z" fill={LEAF} />
      <path d="M13 24H20V39H13ZM35 24H42V39H35Z" fill="#6d7b8a" />
      <path d="M10 20Q12 8 27 8T45 22V31H12Z" fill="#8494a4" />
      <path d="M20 26H27V39H20ZM30 26H36V39H30Z" fill="#8494a4" />
      <path
        d="M40 10Q54 6 56 19 57 30 53 38"
        fill="none"
        stroke="#8494a4"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="47" cy="15" r="9" fill="#8494a4" />
      <path d="M38 10Q47 12 45 23 37 25 35 16Z" fill="#6d7b8a" />
      <circle cx="51" cy="14" r="1.5" fill={INK} />
      <path d="M50 22 56 27" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17 6H33V12Q25 15 17 12Z" fill="#c4452f" />
    </>
  ),
  // Sen làng Sen
  ngheAn: (
    <>
      <path d="M0 33H64V42H0Z" fill={WATER} />
      <ellipse cx="13" cy="36" rx="13" ry="4" fill={DEEP} />
      <ellipse cx="53" cy="36" rx="11" ry="4" fill={LEAF} />
      <path d="M32 34Q8 32 10 14 22 16 32 34ZM32 34Q56 32 54 14 42 16 32 34Z" fill="#ec7fae" />
      <path d="M32 34Q15 24 20 7 31 14 32 34ZM32 34Q49 24 44 7 33 14 32 34Z" fill="#f6a5c6" />
      <path d="M32 34Q23 18 32 2 41 18 32 34Z" fill="#fbd0e0" />
    </>
  ),
  // Động Phong Nha
  quangTri: (
    <>
      <path d="M2 42V22Q8 4 24 7 34 -2 46 7 62 8 62 26V42Z" fill="#6f8f5d" />
      <path d="M13 42V30Q14 14 32 14T51 30V42Z" fill="#1d3346" />
      <path d="M21 17 24 27 27 15ZM33 14 36 25 39 15.500ZM43 18 45 26 48 22Z" fill="#6f8f5d" />
      <path d="M13 35H51V42H13Z" fill={WATER} />
      <path d="M21 33Q32 38 43 33L40 38H24Z" fill="#c4452f" />
      <path d="M27 32 32 27 37 32Z" fill="#f2dfa8" />
    </>
  ),
  // Tam Cốc – Tràng An
  ninhBinh: (
    <>
      <Karst x={2} w={22} h={28} fill={LEAF} />
      <Karst x={38} w={24} h={32} fill={DEEP} />
      <Karst x={20} w={20} h={19} fill="#86bd5e" />
      <path d="M0 33H64V42H0Z" fill={WATER} />
      <path d="M0 33H20Q14 37 0 37ZM64 33H46Q52 37 64 37Z" fill="#e0c13c" />
      <path d="M20 35Q32 40 45 35L42 40H24Z" fill={WOOD} />
      <path d="M28 33 34 27 40 33Z" fill="#f7e7b7" />
    </>
  ),
  // Ngọ Môn
  hue: (
    <>
      <path d="M4 26H60V42H4Z" fill="#b5553c" />
      <path d="M9 42V33H15V42ZM27 42V31H37V42ZM49 42V33H55V42Z" fill="#4a1f18" />
      <path d="M14 20H50V26H14Z" fill="#8c2f22" />
      <path d="M8 21Q14 19 17 13H47Q50 19 56 21Z" fill="#f0b429" />
      <path d="M24 8H40V13H24Z" fill="#8c2f22" />
      <path d="M18 9Q23 7 25 2H39Q41 7 46 9Z" fill="#f0b429" />
      <path d="M4 26H60V29H4Z" fill="#e0a08a" />
    </>
  ),
  // Đà Lạt: biệt thự trên đồi thông
  lamDong: (
    <>
      <path d="M0 42V34Q18 26 34 33T64 30V42Z" fill={LEAF} />
      <Pine x={9} y={36} s={1.1} />
      <Pine x={56} y={35} s={1.2} />
      <Pine x={47} y={37} s={0.8} />
      <path d="M20 22H42V38H20Z" fill="#fff3d9" />
      <path d="M16 23 25 9H38L46 23Z" fill="#b8432f" />
      <path d="M24 26H29V32H24ZM33 27H38V38H33Z" fill="#6b4a8f" />
      <path d="M35 6H39V13H35Z" fill="#8c2f22" />
      <g fill="#c77be0">
        <circle cx="17" cy="38" r="2.2" />
        <circle cx="22" cy="40" r="2.200" />
        <circle cx="44" cy="40" r="2.200" />
      </g>
    </>
  ),
  // Biển Nha Trang
  khanhHoa: (
    <>
      <circle cx="48" cy="11" r="8" fill="#ffb52e" />
      <path d="M0 22H64V34H0Z" fill={WATER} />
      <path d="M6 26H22M34 25H54M20 30H38" stroke={FOAM} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M0 42V34Q20 28 40 33T64 32V42Z" fill="#f4dca0" />
      <path
        d="M17 38Q18 24 23 14"
        fill="none"
        stroke={WOOD}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M23 14Q12 6 5 14 15 11 23 14ZM23 14Q20 3 10 2 19 6 23 14ZM23 14Q32 3 40 9 30 9 23 14ZM23 14Q35 13 37 22 31 15 23 14Z"
        fill={DEEP}
      />
      <path d="M38 34Q41 25 49 25T60 34Z" fill="#e2572b" />
      <path d="M49 25V40" stroke="#fff" strokeWidth="1.6" />
    </>
  ),
  // Cầu Rồng
  daNang: (
    <>
      <path d="M0 33H64V42H0Z" fill={WATER} />
      <path d="M0 27H64V31H0Z" fill="#7c8796" />
      <path d="M12 31H16V39H12ZM34 31H38V39H34ZM54 31H57V39H54Z" fill="#5d6776" />
      <path
        d="M1 24Q10 4 20 22T40 20 53 13"
        fill="none"
        stroke="#f0b429"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M7 11 9 6 13 9ZM28 26 31 30 33 25ZM43 14 45 9 48 13Z" fill="#d98a12" />
      <path d="M49 6 53 9 62 10 59 13 63 16 53 19Q47 14 49 6Z" fill="#f0b429" />
      <circle cx="54" cy="12" r="1.500" fill={INK} />
    </>
  ),
  // Vịnh Hạ Long
  quangNinh: (
    <>
      <Karst x={0} w={18} h={24} fill={DEEP} />
      <Karst x={44} w={20} h={30} fill="#3f8a5b" />
      <path d="M0 32H64V42H0Z" fill={WATER} />
      <path d="M31 2Q18 10 17 30H30ZM34 6Q46 12 46 30H34Z" fill="#c9582c" />
      <path d="M19 19H30M18 25H30M35 18H44M35 24H46" stroke="#8c3517" strokeWidth="1.2" />
      <path d="M12 31H51L46 38H18Z" fill={WOOD} />
    </>
  ),
  // Tháp Rùa
  haNoi: (
    <>
      <path d="M0 34H64V42H0Z" fill="#3f9d86" />
      <path d="M13 35Q32 28 51 35Z" fill={LEAF} />
      <path d="M19 22H45V33H19Z" fill="#cdbd97" />
      <path d="M23 12H41V22H23Z" fill="#dccfae" />
      <path d="M27 5H37V12H27Z" fill="#cdbd97" />
      <path d="M25 6 32 0 39 6ZM17 23H47V21H17ZM21 13H43V11H21Z" fill="#8a7a55" />
      <path
        d="M22 33V28A2.500 2.500 0 0 1 27 28V33ZM29.500 33V28A2.500 2.500 0 0 1 34.500 28V33ZM37 33V28A2.500 2.500 0 0 1 42 28V33ZM26 20V17A2 2 0 0 1 30 17V20ZM34 20V17A2 2 0 0 1 38 17V20Z"
        fill="#4c412a"
      />
      <path d="M8 38H20M40 39H56" stroke="#9fdcc9" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  // Chợ Bến Thành và Landmark 81
  hoChiMinh: (
    <>
      <path d="M46 38V12H50V5H53V0H55V5H58V12H62V38Z" fill="#7aa7d0" />
      <path d="M4 38V20H14V38Z" fill="#9dbfdf" />
      <path d="M50 14V36M54 8V36M58 14V36M9 22V36" stroke="#dcecf8" strokeWidth="1.300" />
      <path d="M10 27H54V40H10Z" fill="#f3dca6" />
      <path d="M8 28 14 22H50L56 28Z" fill="#c4452f" />
      <path d="M25 11H39V40H25Z" fill="#fbeac2" />
      <path d="M23 12 32 4 41 12Z" fill="#c4452f" />
      <circle cx="32" cy="18" r="4.500" fill="#fff" stroke={INK} strokeWidth="1.300" />
      <path d="M32 15.500V18H34" fill="none" stroke={INK} strokeWidth="1.300" />
      <path d="M28 40V33A4 4 0 0 1 36 33V40ZM14 40V33H20V40ZM44 40V33H50V40Z" fill="#7a4a26" />
      <path d="M2 40H62V42H2Z" fill="#8b94a0" />
    </>
  ),
  gaHaNoi: (
    <>
      <path d="M0 38H64" stroke="#8b94a0" strokeWidth="3" />
      <path d="M4 38V20Q4 12 12 12H40Q54 12 61 30V34Q61 38 57 38Z" fill="#c4452f" />
      <path d="M4 29H60L61 32V34H4Z" fill="#fff" />
      <path d="M9 17H18V25H9ZM22 17H31V25H22ZM35 17H42Q49 18 53 25H35Z" fill="#bfe3f2" />
      <circle cx="14" cy="38" r="3.500" fill={INK} />
      <circle cx="26" cy="38" r="3.500" fill={INK} />
      <circle cx="48" cy="38" r="3.500" fill={INK} />
    </>
  ),
  cangHaiPhong: (
    <>
      <path d="M0 34Q16 30 32 34T64 34V42H0Z" fill={WATER} />
      <path d="M14 17H25V27H14Z" fill="#e2572b" />
      <path d="M26 17H37V27H26Z" fill="#f2c21f" />
      <path d="M20 8H31V17H20Z" fill="#2f8f6b" />
      <path d="M40 9H51V27H40Z" fill="#f4f0e4" />
      <path d="M42 12H49V16H42Z" fill="#4a7fa8" />
      <path d="M46 3H50V9H46Z" fill="#c4452f" />
      <path d="M4 26H60L54 38H12Z" fill="#20407f" />
      <path d="M8 34H56L54 38H12Z" fill="#c4452f" />
    </>
  ),
  noiBai: (
    <>
      <path d="M0 37H64V42H0Z" fill="#7c8796" />
      <path d="M4 39.500H14M22 39.500H32M40 39.500H50" stroke="#fff" strokeWidth="1.600" />
      <g transform="rotate(-18 32 20)">
        <path d="M4 20Q4 15 10 15H50Q61 16 62 21 60 25 50 25H12Q5 25 4 20Z" fill="#fff" />
        <path d="M4 20 1 6H9L16 16Z" fill="#c4452f" />
        <path d="M26 21H40L24 36H18Z" fill="#8fa3b8" />
        <path d="M30 15 22 5H27L41 15Z" fill="#b9c7d6" />
        <path d="M52 18H58Q60 19 60 20H52Z" fill="#4a7fa8" />
        <path d="M4 21.500H61Q59 25 50 25H12Q5 25 4 21.500Z" fill="#dbe5ee" />
      </g>
    </>
  ),
  tanSonNhat: (
    <>
      <path d="M0 37H64V42H0Z" fill="#7c8796" />
      <path d="M8 37V17H16V37Z" fill="#dbe5ee" />
      <path d="M3 9H21L18 18H6Z" fill="#4a7fa8" />
      <path d="M2 7H22V10H2Z" fill={INK} />
      <path d="M22 30Q22 26 27 26H54Q62 27 63 31 61 35 54 35H27Q22 35 22 30Z" fill="#fff" />
      <path d="M22 29 19 16H26L32 27Z" fill="#2f8f6b" />
      <path d="M36 31H48L38 39H31Z" fill="#8fa3b8" />
      <path d="M55 28H60Q62 29 62 30.500H55Z" fill="#4a7fa8" />
      <circle cx="32" cy="37" r="2" fill={INK} />
      <circle cx="54" cy="37" r="2" fill={INK} />
    </>
  ),
};

export const Scenery = ({ id }: { id: LandId | StationId }) => SCENERY[id];

/** Tranh các ô đặc biệt trong khung 64 × 64. */
const SPECIALS: Record<Exclude<Tile["kind"], "land" | "station">, ReactNode> = {
  // Mũi tên theo chiều đi, trên nền lá cờ xuất phát
  start: (
    <>
      <path d="M14 4V60" stroke="#7a1c14" strokeWidth="4" strokeLinecap="round" />
      <path d="M16 6Q28 0 38 7T60 7V36Q48 42 38 35T16 35Z" fill="#fff" />
      <path
        d="M16 6Q22 3 27 4V18H16ZM38 7Q43 10 49 9V22H38V18H27V32Q32 32 38 35V22M49 22H60V36Q54 39 49 38ZM16 18"
        fill="#26323f"
      />
    </>
  ),
  jail: (
    <>
      <path d="M8 60V20L32 4 56 20V60Z" fill="#8d98a8" />
      <path d="M4 22 32 2 60 22H52L32 9 12 22Z" fill="#5d6776" />
      <path d="M16 28H48V60H16Z" fill="#26323f" />
      <path d="M22 28V60M32 28V60M42 28V60" stroke="#c5cdd8" strokeWidth="3.500" />
    </>
  ),
  // Hũ vàng
  festival: (
    <>
      <path d="M12 28Q32 6 52 28Z" fill="#ffd34d" />
      <g fill="#fff0a8" stroke="#d98a12" strokeWidth="2">
        <circle cx="22" cy="20" r="7" />
        <circle cx="42" cy="20" r="7" />
        <circle cx="32" cy="13" r="7" />
      </g>
      <path d="M14 26H50Q62 42 48 58H16Q2 42 14 26Z" fill="#b0361f" />
      <path d="M11 24H53V31H11Z" fill="#d9542f" />
      <path d="M32 35 41 44 32 53 23 44Z" fill="#ffd34d" />
    </>
  ),
  goToJail: (
    <>
      <path d="M26 8H38V16H26Z" fill="#e2352b" />
      <path
        d="M32 0V4M18 4 22 8M46 4 42 8"
        stroke="#ffd34d"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M10 34 18 16H46L54 34Z" fill="#dbe5ee" />
      <path d="M16 32 21 20H30V32ZM34 20H43L48 32H34Z" fill="#26323f" />
      <path d="M2 34H62V52H2Z" fill="#fff" />
      <path d="M2 42H62V48H2Z" fill="#1d57b8" />
      <circle cx="15" cy="53" r="8" fill="#26323f" />
      <circle cx="49" cy="53" r="8" fill="#26323f" />
      <circle cx="15" cy="53" r="3" fill="#dbe5ee" />
      <circle cx="49" cy="53" r="3" fill="#dbe5ee" />
    </>
  ),
  // Bao lì xì
  chance: (
    <>
      <path d="M12 6H52V60H12Z" fill="#d3302a" />
      <path d="M12 6H52L32 26Z" fill="#a81e1a" />
      <circle cx="32" cy="24" r="8" fill="#ffd34d" />
      <path
        d="M26 40Q26 34 32 34T38 40Q38 44 32 45V49"
        fill="none"
        stroke="#ffd34d"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="55" r="2.500" fill="#ffd34d" />
    </>
  ),
  tax: (
    <>
      <path d="M12 2H52V60L45 55 38.500 60 32 55 25.500 60 19 55 12 60Z" fill="#fff" />
      <path d="M19 12H45M19 20H38" stroke="#8b94a0" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M22 46 42 28" stroke="#d3302a" strokeWidth="4.500" strokeLinecap="round" />
      <circle cx="24" cy="31" r="4.500" fill="none" stroke="#d3302a" strokeWidth="3.500" />
      <circle cx="41" cy="44" r="4.500" fill="none" stroke="#d3302a" strokeWidth="3.500" />
    </>
  ),
};

export const SpecialArt = ({ kind }: { kind: keyof typeof SPECIALS }) => SPECIALS[kind];

/** Nhà nhỏ, tâm đáy ở (0, 0), rộng 24. */
export const House = () => (
  <g>
    <path d="M-10 0V-13H10V0Z" fill="#fff8e6" />
    <path d="M3 0V-13H10V0Z" fill="#e2d5b4" />
    <path d="M-13 -12 0 -24 13 -12Z" fill="var(--seat)" />
    <path d="M-3 0V-8H2V0Z" fill="#7a4a26" />
  </g>
);

/** Khách sạn, tâm đáy ở (0, 0), rộng 72. */
export const Hotel = () => (
  <g>
    <path d="M-34 0V-22H34V0Z" fill="#fff8e6" />
    <path d="M-14 0V-36H14V0Z" fill="#ffe9b0" />
    <path d="M-37 -21H-14V-26H-37ZM14 -21H37V-26H14ZM-18 -35H18L0 -50Z" fill="var(--seat)" />
    <path
      d="M-29 -17H-24V-11H-29ZM-20 -17H-16V-11H-20ZM24 -17H29V-11H24ZM16 -17H20V-11H16ZM-9 -30H-4V-23H-9ZM4 -30H9V-23H4Z"
      fill="#4a7fa8"
    />
    <path d="M-5 0V-14H5V0Z" fill="#7a4a26" />
    <path d="M0 -47 2 -43 6 -43 3 -40 4 -36 0 -38 -4 -36 -3 -40 -6 -43 -2 -43Z" fill="#ffd34d" />
  </g>
);
