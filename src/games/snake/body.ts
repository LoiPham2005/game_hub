/** Hình học của rắn, dùng chung cho luật ở server và phần đoán trước trên trình duyệt. */
export type Head = { x: number; y: number; heading: number };
export type Steer = { aim: number; boost: boolean };

export const START_MASS = 20;
/** Nhẹ hơn ngần này thì hết sức tăng tốc. */
export const BOOST_MIN_MASS = 14;
const SPEED = 9;
const BOOST_SPEED = 16;
/** Khoảng cách tối thiểu giữa hai đốt được ghi lại. */
export const NODE_GAP = 20;

export const radiusOf = (mass: number) => 13 + Math.min(20, Math.sqrt(mass) * 0.85);
export const lengthOf = (mass: number) => 110 + mass * 1.7;
/** Rắn càng to càng quay chậm, nên rắn bé luôn có cửa luồn lách. */
const turnOf = (mass: number) => 0.24 - Math.min(0.12, mass * 0.0003);
export const canBoost = (mass: number) => Math.floor(mass) > BOOST_MIN_MASS;

export function wrapAngle(angle: number): number {
  const turns = Math.PI * 2;
  return angle - turns * Math.round(angle / turns);
}

const round = (value: number, unit: number) => Math.round(value * unit) / unit;

/** Đầu rắn trườn một nhịp. Làm tròn đúng bằng độ chính xác gửi đi, để hai bên tính ra như nhau. */
export function stepHead({ x, y, heading }: Head, { aim, boost }: Steer, mass: number): Head {
  // Trình duyệt chỉ biết phần nguyên của khối lượng.
  const most = turnOf(Math.floor(mass));
  const turn = Math.max(-most, Math.min(most, wrapAngle(aim - heading)));
  const next = round(wrapAngle(heading + turn), 1000);
  const speed = boost && canBoost(mass) ? BOOST_SPEED : SPEED;
  return {
    x: round(x + Math.cos(next) * speed, 10),
    y: round(y + Math.sin(next) * speed, 10),
    heading: next,
  };
}
