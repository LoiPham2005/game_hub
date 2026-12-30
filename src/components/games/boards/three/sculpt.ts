import { Color, SphereGeometry, TorusGeometry, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { merge, paint } from "./shapes";

// Bán kính theo ba trục, đủ mượt với nhân vật chỉ cao vài chục pixel trên điện thoại.
export function oval(x: number, y: number, z: number, color: string, n = 10) {
  return paint(new SphereGeometry(1, n, Math.max(5, Math.floor(n * 0.6))).scale(x, y, z), color);
}

export function bevel(w: number, h: number, d: number, r: number, color: string) {
  return paint(new RoundedBoxGeometry(w, h, d, 1, r), color);
}

export function rim(r: number, thickness: number, color: string) {
  return paint(new TorusGeometry(r, thickness, 6, 20), color);
}

// Màu chuyển theo chiều cao, dùng cho kính phản chiếu và các vùng khuất dưới cằm.
export function gradient(g: BufferGeometry, low: string, high: string) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const position = g.getAttribute("position"),
    colors = g.getAttribute("color");
  const a = new Color(low),
    b = new Color(high),
    c = new Color();
  for (let i = 0; i < position.count; i++) {
    const t = (position.getY(i) - min.y) / (max.y - min.y || 1);
    c.lerpColors(a, b, t * t);
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

// Gộp các chi tiết cùng chuyển động ngay khi dựng hình. Trục +Z là hướng mặt.
export class Sculpt {
  private readonly parts: BufferGeometry[] = [];
  add(g: BufferGeometry, x = 0, y = 0, z = 0) {
    this.parts.push(g.translate(x, y, z));
  }
  build() {
    return merge(this.parts);
  }
}
