import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Khối cơ bản đã tô màu vào từng đỉnh: ghép cả trăm khối thành một hình thì card đồ hoạ chỉ phải vẽ
 * một lần.
 */
export function paint(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((part) => {
    const plain = part.index ? part.toNonIndexed() : part;
    // Khối nhiều mặt không có uv thì không ghép chung được; cảnh tô màu theo đỉnh nên bỏ hẳn.
    plain.deleteAttribute("uv");
    return plain;
  });
  return mergeGeometries(flat);
}

export const box = (width: number, height: number, depth: number, color: string) =>
  paint(new BoxGeometry(width, height, depth), color);
export const cone = (radius: number, height: number, color: string, sides = 7) =>
  paint(new ConeGeometry(radius, height, sides), color);
export const tube = (top: number, bottom: number, height: number, color: string, sides = 8) =>
  paint(new CylinderGeometry(top, bottom, height, sides), color);
export const ball = (radius: number, color: string, detail = 1) =>
  paint(new IcosahedronGeometry(radius, detail), color);
export const round = (radius: number, color: string, segments = 16) =>
  paint(new SphereGeometry(radius, segments, Math.round(segments * 0.7)), color);

/** Tính lại hướng mặt để khối trông như gấp giấy. */
export function faceted(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.computeVertexNormals();
  return flat;
}
