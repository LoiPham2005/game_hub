import type { ReactNode } from "react";
import { SYMBOLS } from "@/games/baucua/logic";

const INK = "#33180c";

/** Sáu hình tự vẽ theo lối tranh Đông Hồ: nét đậm, mảng màu phẳng. Khung 100 × 100. */
const ART: Record<(typeof SYMBOLS)[number], ReactNode> = {
  deer: (
    <>
      {/* Gạc */}
      <g fill="none" stroke={INK} strokeWidth="8.500">
        <path d="M40 34C30 26 26 18 27 6M30 22 16 17M28 13 36 7M60 34C70 26 74 18 73 6M70 22 84 17M72 13 64 7" />
      </g>
      <g fill="none" stroke="#c98a3c" strokeWidth="4">
        <path d="M40 34C30 26 26 18 27 6M30 22 16 17M28 13 36 7M60 34C70 26 74 18 73 6M70 22 84 17M72 13 64 7" />
      </g>
      <path d="M36 44C22 34 10 36 6 44c8 10 20 12 31 8z" fill="#c9743a" />
      <path d="M64 44c14-10 26-8 30 0-8 10-20 12-31 8z" fill="#c9743a" />
      <path
        d="M31 44C14 43 14 45 12 45c6 4 12 5 20 4zM69 44c17-1 17 1 19 1-6 4-12 5-20 4z"
        fill="#f3c7a0"
        stroke="none"
      />
      <path
        d="M50 28C38 28 31 36 32 48L38 74C40 86 44 92 50 92S60 86 62 74L68 48C69 36 62 28 50 28Z"
        fill="#d9843f"
      />
      <path
        d="M50 58C42 58 40 70 41 78 42 87 46 91 50 91S58 87 59 78C60 70 58 58 50 58Z"
        fill="#fbe6cb"
        stroke="none"
      />
      <path d="M44 79h12l-6 7z" fill={INK} />
      <path d="M50 86v2" />
      <circle cx="40" cy="55" r="4" fill={INK} stroke="none" />
      <circle cx="60" cy="55" r="4" fill={INK} stroke="none" />
      <circle cx="41.200" cy="53.600" r="1.300" fill="#fff" stroke="none" />
      <circle cx="61.200" cy="53.600" r="1.300" fill="#fff" stroke="none" />
      <g fill="#fbe6cb" stroke="none">
        <circle cx="50" cy="36" r="2.600" />
        <circle cx="44" cy="41" r="2.200" />
        <circle cx="56" cy="41" r="2.200" />
        <circle cx="50" cy="46" r="2.200" />
      </g>
    </>
  ),
  gourd: (
    <>
      <path d="M50 22C50 12 56 7 64 8" fill="none" stroke={INK} strokeWidth="8.500" />
      <path d="M50 22C50 12 56 7 64 8" fill="none" stroke="#5a8f2c" strokeWidth="4" />
      <path d="M56 14C66 6 82 10 88 22 76 28 62 26 56 14Z" fill="#6fb53a" />
      <path d="M62 16 82 21" fill="none" strokeWidth="2" />
      <path d="M42 16C34 8 22 10 16 20c10 7 20 5 26-4z" fill="#6fb53a" />
      <path
        d="M50 20C40 20 34 27 35 35 36 41 40 43 38 47 24 52 17 62 18 73 20 88 34 94 50 94S80 88 82 73C83 62 76 52 62 47 60 43 64 41 65 35 66 27 60 20 50 20Z"
        fill="#f2b632"
      />
      <path
        d="M41 30c1-4 4-6 7-6M27 70c1-8 6-14 13-17"
        fill="none"
        stroke="#fff3c0"
        strokeWidth="4.500"
      />
      <path d="M71 62c5 8 4 18-4 23" fill="none" stroke="#c57f12" strokeWidth="4.500" />
      <path d="M37 46Q50 54 63 46L64 52Q50 60 36 52Z" fill="#d6312b" />
      <path
        d="M56 54C62 60 66 60 68 66M52 56C54 64 52 66 54 72"
        fill="none"
        stroke={INK}
        strokeWidth="7"
      />
      <path
        d="M56 54C62 60 66 60 68 66M52 56C54 64 52 66 54 72"
        fill="none"
        stroke="#d6312b"
        strokeWidth="3.400"
      />
    </>
  ),
  rooster: (
    <>
      {/* Đuôi */}
      <path
        d="M66 56C74 40 74 24 62 12 82 14 92 32 86 52 96 48 98 56 94 64 88 76 76 80 66 78Z"
        fill="#1f6f63"
      />
      <path d="M70 62C80 48 80 32 72 20" fill="none" stroke="#f2b632" strokeWidth="4" />
      <path d="M74 68C84 62 88 58 90 54" fill="none" stroke="#d6312b" strokeWidth="4" />
      {/* Chân */}
      <path d="M44 82v11M58 82v11M37 95h14M51 95h14" fill="none" stroke={INK} strokeWidth="6.500" />
      <path d="M44 82v11M58 82v11M38 95h12M52 95h12" fill="none" stroke="#f0a01e" strokeWidth="3" />
      <path d="M28 34C22 52 22 84 52 84 74 84 80 70 74 56 62 60 52 54 48 34Z" fill="#e2572b" />
      <path d="M44 62C48 74 60 78 70 68 64 60 54 58 44 62Z" fill="#f2b632" />
      <path d="M51 66 62 70M55 63 66 66" fill="none" strokeWidth="2.200" />
      {/* Cổ và đầu */}
      <path
        d="M26 30C24 44 26 54 30 60L36 53 41 60 45 52 51 55C52 44 50 36 49 30Z"
        fill="#f2b632"
      />
      <path
        d="M24 22C20 16 24 10 29 12 28 4 37 3 38 9 42 4 50 7 48 14 53 13 54 20 50 23Z"
        fill="#d6312b"
      />
      <circle cx="37" cy="28" r="13.500" fill="#f2b632" />
      <path d="M25 26 11 31 25 36Z" fill="#f08a1e" />
      <path d="M22 36C18 42 20 50 25 50S31 42 28 38Z" fill="#d6312b" />
      <circle cx="34" cy="26" r="4" fill="#fff" strokeWidth="2" />
      <circle cx="33" cy="26" r="1.800" fill={INK} stroke="none" />
    </>
  ),
  fish: (
    <>
      <path
        d="M66 50C76 42 82 28 96 26 90 38 90 44 92 52 96 62 94 70 98 78 84 78 76 66 66 58Z"
        fill="#f2b632"
      />
      <path d="M74 48 88 34M76 54 88 53M75 60 90 72" fill="none" strokeWidth="2.200" />
      <path d="M36 32C44 14 58 16 68 26 64 30 62 36 62 40Z" fill="#f2b632" />
      <path d="M46 28 52 21M54 31 60 24" fill="none" strokeWidth="2.200" />
      <path d="M40 72C42 86 52 88 60 84 58 80 57 76 57 70Z" fill="#f2b632" />
      <path
        d="M4 54C14 34 32 28 48 32 62 35 70 44 74 54 68 66 56 76 40 76 24 76 12 68 4 54Z"
        fill="#e2412b"
      />
      <path d="M34 32C40 44 40 64 32 75 18 72 10 64 4 54 12 40 22 34 34 32Z" fill="#fbd9a0" />
      <g fill="none" stroke="#fbd9a0" strokeWidth="2.800">
        <path d="M46 40q6 5 0 10q6 5 0 10q6 4 1 9M56 43q5 4 0 9q5 5 0 9q3 3 1 6" />
      </g>
      <circle cx="19" cy="50" r="5.500" fill="#fff" strokeWidth="2.400" />
      <circle cx="18" cy="50" r="2.500" fill={INK} stroke="none" />
      <path d="M5 55q7 4 11 3" fill="none" strokeWidth="2.600" />
      <path d="M8 60C4 66 6 72 10 74M12 63C10 70 13 75 17 76" fill="none" strokeWidth="2.400" />
      <path d="M30 56C38 56 42 62 40 70 33 68 29 62 30 56Z" fill="#f2b632" />
    </>
  ),
  crab: (
    <>
      {/* Chân */}
      <g fill="none" stroke={INK} strokeWidth="8.500">
        <path d="M24 60 8 56 4 66M24 68 9 70 7 80M30 76 18 82 19 91M76 60 92 56 96 66M76 68 91 70 93 80M70 76 82 82 81 91" />
      </g>
      <g fill="none" stroke="#e2572b" strokeWidth="4">
        <path d="M24 60 8 56 4 66M24 68 9 70 7 80M30 76 18 82 19 91M76 60 92 56 96 66M76 68 91 70 93 80M70 76 82 82 81 91" />
      </g>
      {/* Càng */}
      <path d="M28 54 20 42M72 54 80 42" fill="none" stroke={INK} strokeWidth="11" />
      <path d="M28 54 20 42M72 54 80 42" fill="none" stroke="#e2572b" strokeWidth="6" />
      <path
        d="M24 44C8 44 2 30 10 14 13 20 16 24 20 25 20 18 24 12 30 10 38 26 36 42 24 44Z"
        fill="#d6312b"
      />
      <path
        d="M76 44C92 44 98 30 90 14 87 20 84 24 80 25 80 18 76 12 70 10 62 26 64 42 76 44Z"
        fill="#d6312b"
      />
      {/* Mắt */}
      <path d="M41 50V38M59 50V38" fill="none" strokeWidth="4" />
      <circle cx="41" cy="36" r="6" fill="#fff" />
      <circle cx="59" cy="36" r="6" fill="#fff" />
      <circle cx="42" cy="36" r="2.600" fill={INK} stroke="none" />
      <circle cx="58" cy="36" r="2.600" fill={INK} stroke="none" />
      <path
        d="M50 46C28 46 16 58 20 72 24 84 38 88 50 88S76 84 80 72C84 58 72 46 50 46Z"
        fill="#e8622f"
      />
      <path d="M28 60q6-8 15-8" fill="none" stroke="#ffc48a" strokeWidth="4.500" />
      <path d="M41 74q9 8 18 0" fill="none" strokeWidth="3.200" />
      <g fill="#b9331b" stroke="none">
        <circle cx="31" cy="69" r="2.800" />
        <circle cx="69" cy="69" r="2.800" />
        <circle cx="50" cy="59" r="2.600" />
        <circle cx="61" cy="58" r="2" />
      </g>
    </>
  ),
  shrimp: (
    <>
      {/* Râu */}
      <path
        d="M30 32C18 24 10 14 6 4M28 36C16 34 8 28 3 20M34 28C28 18 28 10 30 3"
        fill="none"
        stroke={INK}
        strokeWidth="3.200"
      />
      {/* Chân bơi */}
      <g fill="none" stroke={INK} strokeWidth="7">
        <path d="M34 54 22 62M42 60 32 72M52 62 46 76M60 60 60 74" />
      </g>
      <g fill="none" stroke="#f08a4a" strokeWidth="3.200">
        <path d="M34 54 22 62M42 60 32 72M52 62 46 76M60 60 60 74" />
      </g>
      {/* Đuôi */}
      <path
        d="M54 84C44 82 36 86 32 94 42 98 52 96 58 90ZM56 88C50 90 48 95 50 99 60 99 66 94 66 88Z"
        fill="#d6312b"
      />
      {/* Thân cong */}
      <path
        d="M20 42C24 26 44 18 62 22 84 27 96 44 92 64 88 82 72 92 54 90 52 88 52 85 54 82 66 82 72 74 72 64 72 56 64 54 54 58 40 62 26 56 20 42Z"
        fill="#ef7038"
      />
      <path d="M20 42C24 26 40 20 52 21 50 34 48 46 48 59 36 60 25 54 20 42Z" fill="#e2472b" />
      <path
        d="M66 23C62 34 62 46 64 55M82 34C74 40 70 48 70 57M92 52C84 52 76 56 72 62M88 74C82 70 77 68 71 69M74 87C73 81 70 78 66 77"
        fill="none"
        strokeWidth="2.800"
      />
      <path d="M10 38C16 36 22 36 28 38" fill="none" strokeWidth="4" />
      <circle cx="33" cy="38" r="5" fill="#fff" strokeWidth="2.400" />
      <circle cx="32" cy="38" r="2.300" fill={INK} stroke="none" />
      <path d="M44 27q8-2 15 0" fill="none" stroke="#ffc9a0" strokeWidth="3.600" />
    </>
  ),
};

export function SymbolArt({ cell, className }: { cell: number; className?: string }) {
  return (
    <svg
      viewBox="-4 -2 108 104"
      className={className}
      stroke={INK}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ART[SYMBOLS[cell]!]}
    </svg>
  );
}
