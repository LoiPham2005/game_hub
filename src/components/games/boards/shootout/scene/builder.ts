import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { merge } from "../../three/shapes";
import { skinTexture, type Skin } from "./textures";

type BoxStyle = {
  skin: Skin;
  color: string;
  /** Một ô hoạ tiết rộng bao nhiêu mét; bỏ trống là phủ kín mỗi mặt đúng một ô. */
  tile?: number;
  /** Chân khối tối hơn đỉnh, giả bóng ở chỗ giáp đất. */
  shade?: number;
};

/** Gom các khối theo chất liệu, để cả bản đồ chỉ tốn vài lần vẽ. */
export class Builder {
  private readonly skins = new Map<Skin, BufferGeometry[]>();
  private readonly plain: BufferGeometry[] = [];

  /** Khối hộp có hoạ tiết; `x`, `z` là tâm, `y` là đáy. */
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    { skin, color, tile, shade = 0.68 }: BoxStyle,
  ): void {
    const geometry = new BoxGeometry(w, h, d);
    const uv = geometry.getAttribute("uv");
    const position = geometry.getAttribute("position");
    if (tile)
      for (let i = 0; i < uv.count; i++) {
        // Thứ tự mặt của BoxGeometry: ±x, ±y, ±z, mỗi mặt bốn đỉnh.
        const face = Math.floor(i / 8);
        const [across, up] = face === 0 ? [d, h] : face === 1 ? [w, d] : [w, h];
        uv.setXY(i, (uv.getX(i) * across) / tile, (uv.getY(i) * up) / tile);
      }
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const light = position.getY(i) > 0 ? 1 : shade;
      colors.set([r * light, g * light, b * light], i * 3);
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.translate(x, y + h / 2, z);
    this.skins.set(skin, [...(this.skins.get(skin) ?? []), geometry]);
  }

  /** Chi tiết trơn, đã tô màu sẵn vào đỉnh. */
  add(...geometries: BufferGeometry[]): void {
    this.plain.push(...geometries);
  }

  build(): Group {
    const group = new Group();
    const place = (geometry: BufferGeometry, material: MeshLambertMaterial) => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    };
    for (const [skin, geometries] of this.skins)
      place(
        mergeGeometries(geometries),
        new MeshLambertMaterial({ map: skinTexture(skin), vertexColors: true }),
      );
    if (this.plain.length > 0)
      place(merge(this.plain), new MeshLambertMaterial({ vertexColors: true }));
    return group;
  }
}
