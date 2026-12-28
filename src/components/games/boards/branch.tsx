const BRANCHES = {
  apricot: { petal: "#ffcf2e", edge: "#eba50c", heart: "#c25a10" },
  peach: { petal: "#ff9fbd", edge: "#ec6f97", heart: "#a8264f" },
};
/** [x, y, cỡ, xoay] */
const FLOWERS: [number, number, number, number][] = [
  [150, 40, 1.15, 10],
  [118, 66, 0.9, 40],
  [96, 34, 0.8, 0],
  [74, 84, 1.05, 25],
  [44, 58, 0.8, 60],
  [40, 112, 0.95, 5],
  [20, 88, 0.62, 30],
];

/** Cành mai hoặc cành đào thò ra từ góc trên bên phải; muốn góc trái thì lật bằng CSS. */
export function Branch({ kind, className }: { kind: keyof typeof BRANCHES; className: string }) {
  const { petal, edge, heart } = BRANCHES[kind];
  return (
    <svg viewBox="0 0 190 140" className={className} aria-hidden="true">
      <g fill="none" stroke="#6b3d1e" strokeLinecap="round">
        <path d="M194 6C160 34 122 44 92 70S50 104 28 122" strokeWidth="6.5" />
        <path
          d="M138 38C122 30 108 30 92 26M96 66C74 62 58 60 38 52M66 92C48 92 34 90 14 84"
          strokeWidth="3.6"
        />
      </g>
      {FLOWERS.map(([x, y, size, turn], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
          {[0, 72, 144, 216, 288].map((angle) => (
            <path
              key={angle}
              d="M0 0C-9-6-9-16 0-18 9-16 9-6 0 0Z"
              transform={`rotate(${angle})`}
              fill={petal}
              stroke={edge}
              strokeWidth="1"
            />
          ))}
          <circle r="3.6" fill={heart} />
          {[36, 108, 180, 252, 324].map((angle) => (
            <circle key={angle} cy="-7" r="1.2" transform={`rotate(${angle})`} fill={heart} />
          ))}
        </g>
      ))}
      {[
        [126, 18],
        [58, 38],
        [30, 128],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4.5" fill={petal} stroke={edge} />
      ))}
    </svg>
  );
}
