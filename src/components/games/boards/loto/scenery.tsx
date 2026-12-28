import type { CSSProperties } from "react";

/** Hàng bóng đèn nhấp nháy quanh sân khấu. */
export function Bulbs({ count }: { count: number }) {
  return (
    <div className="lt-bulbs" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <i key={index} style={{ "--i": index % 3 } as CSSProperties} />
      ))}
    </div>
  );
}

/** Dê hô lô tô: khăn đóng, áo dài đỏ, tay cầm micro. */
export function Host({ isTalking, isHappy }: { isTalking: boolean; isHappy: boolean }) {
  return (
    <svg
      viewBox="0 0 140 172"
      className="lt-host"
      data-talking={isTalking || undefined}
      data-happy={isHappy || undefined}
      aria-hidden="true"
    >
      <g className="lt-host-body">
        {/* Áo dài */}
        <path d="M36 172C34 138 40 112 70 110S108 138 106 172Z" fill="#c9251f" />
        <path d="M70 110C60 128 60 152 63 172H77C80 152 80 128 70 110Z" fill="#a91a17" />
        {[
          [50, 146],
          [92, 148],
          [54, 166],
          [90, 168],
        ].map(([x, y]) => (
          <g key={`${x}${y}`} transform={`translate(${x} ${y})`} fill="none" stroke="#ffd257">
            <circle r="6" strokeWidth="1.600" />
            <path d="M-3 0H3M0-3V3" strokeWidth="1.600" />
          </g>
        ))}
        <path d="M54 112Q70 124 86 112L84 104H56Z" fill="#ffd257" />
        {/* Tay trái chống hông */}
        <path
          d="M42 126C24 132 22 146 38 152"
          fill="none"
          stroke="#c9251f"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <circle cx="40" cy="152" r="7" fill="#fff6e6" />
        <g className="lt-host-head">
          {/* Sừng, tai */}
          <path d="M44 42C32 18 14 20 14 38c8-8 18-2 20 12z" fill="#8a6246" />
          <path d="M96 42c12-24 30-22 30-4-8-8-18-2-20 12z" fill="#8a6246" />
          <path d="M40 62C24 54 14 60 12 72c12 6 24 2 30-4z" fill="#eadcc6" />
          <path d="M100 62c16-8 26-2 28 10-12 6-24 2-30-4z" fill="#eadcc6" />
          <path d="M58 104H82L70 126Z" fill="#e4d6bf" />
          <path
            d="M38 62C38 44 52 36 70 36s32 8 32 26l-7 32c-3 12-13 16-25 16S48 106 45 94Z"
            fill="#fffaf0"
          />
          <ellipse cx="70" cy="92" rx="19" ry="14" fill="#f6e7d3" />
          {/* Khăn đóng */}
          <path
            d="M36 50C38 28 54 22 70 22S102 28 104 50C92 40 82 38 70 38S48 40 36 50Z"
            fill="#23408f"
          />
          <path
            d="M39 44C48 34 58 31 70 31S92 34 101 44M42 37C50 28 60 26 70 26S90 28 98 37"
            fill="none"
            stroke="#4b6cc9"
            strokeWidth="2.200"
          />
          <circle cx="70" cy="33" r="4.500" fill="#ffd257" />
          <circle cx="50" cy="80" r="6" fill="#ffb3a1" opacity="0.75" />
          <circle cx="90" cy="80" r="6" fill="#ffb3a1" opacity="0.75" />
          <g className="lt-host-eyes" fill="#2a1a10">
            <ellipse cx="56" cy="66" rx="4.600" ry="6" />
            <ellipse cx="84" cy="66" rx="4.600" ry="6" />
            <circle cx="57.500" cy="63.500" r="1.700" fill="#fff" />
            <circle cx="85.500" cy="63.500" r="1.700" fill="#fff" />
          </g>
          <path
            className="lt-host-grin"
            d="M50 68q6-9 12 0M78 68q6-9 12 0"
            fill="none"
            stroke="#2a1a10"
            strokeWidth="3.400"
            strokeLinecap="round"
          />
          <path d="M65 83h10l-5 5z" fill="#d98a83" stroke="#d98a83" strokeLinejoin="round" />
          <ellipse className="lt-host-mouth" cx="70" cy="97" rx="8" ry="6" fill="#8c2a26" />
        </g>
        {/* Tay phải cầm micro */}
        <path
          d="M98 128C116 132 116 118 104 108"
          fill="none"
          stroke="#c9251f"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path d="M104 118 94 104" stroke="#2b2b35" strokeWidth="7" strokeLinecap="round" />
        <circle cx="91" cy="100" r="8" fill="#c8ccd8" stroke="#5a6072" strokeWidth="2" />
        <circle cx="103" cy="110" r="7" fill="#fff6e6" />
      </g>
    </svg>
  );
}
