/** Quân ngựa đứng trên đế, cao hơn một ô một chút; gốc toạ độ là tâm ô. */
export function HorseFigure() {
  return (
    <g>
      <ellipse cx="0.050" cy="0.360" rx="0.420" ry="0.150" fill="#0004" />
      <path
        d="M-0.360 0.240v0.080a0.360 0.140 0 0 0 0.720 0v-0.080z"
        fill="var(--coat-dark)"
        stroke="#fff"
        strokeWidth="0.030"
      />
      <ellipse
        cy="0.240"
        rx="0.360"
        ry="0.130"
        fill="var(--coat)"
        stroke="#fff"
        strokeWidth="0.030"
      />
      <path
        d="M-0.240 0.250C-0.280 0-0.180-0.100-0.120-0.200C-0.180-0.220-0.260-0.120-0.340-0.110C-0.440-0.100-0.460-0.220-0.400-0.290C-0.320-0.380-0.280-0.500-0.160-0.580L-0.140-0.720L-0.030-0.630C0.200-0.620 0.320-0.380 0.290-0.100C0.280 0.040 0.230 0.130 0.240 0.250A0.240 0.080 0 0 1-0.240 0.250Z"
        fill="var(--coat)"
        stroke="#fff"
        strokeWidth="0.045"
        strokeLinejoin="round"
      />
      <path
        d="M-0.030-0.630C0.200-0.620 0.320-0.380 0.290-0.100C0.280 0.040 0.230 0.130 0.240 0.250C0.120 0.180 0.180-0.020 0.140-0.200C0.110-0.380 0.060-0.500-0.030-0.630Z"
        fill="var(--coat-dark)"
      />
      <path
        d="M-0.180-0.460C-0.260-0.400-0.310-0.330-0.350-0.260"
        stroke="#fff8"
        strokeWidth="0.050"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="-0.130" cy="-0.430" r="0.045" fill="#1b1205" />
      <circle cx="-0.145" cy="-0.445" r="0.015" fill="#fff" />
      <circle cx="-0.380" cy="-0.200" r="0.020" fill="#1b1205" />
    </g>
  );
}
