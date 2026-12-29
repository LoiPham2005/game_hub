import { type BufferGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import type { GunId } from "@/games/shootout/guns";
import { ball, box, merge, tube } from "../../three/shapes";

const DARK = "#2b3038";
const STEEL = "#59636f";
const LIGHT = "#aab4bf";
const WOOD = "#a9683a";

const barrel = (radius: number, length: number, color: string, sides = 10) =>
  tube(radius, radius, length, color, sides).rotateX(Math.PI / 2);

type Model = { parts: () => BufferGeometry[]; muzzle: number };

/** Mọi khẩu quay nòng về +z, gốc ở báng cầm. */
const MODELS: Record<GunId, Model> = {
  rifle: {
    muzzle: 0.72,
    parts: () => [
      box(0.07, 0.11, 0.42, DARK).translate(0, 0.07, 0.1),
      box(0.075, 0.05, 0.3, "#4f7f4a").translate(0, 0.1, 0.38),
      box(0.078, 0.03, 0.36, "#4f7f4a").translate(0, 0.035, 0.12),
      barrel(0.018, 0.34, STEEL).translate(0, 0.095, 0.56),
      barrel(0.027, 0.08, DARK).translate(0, 0.095, 0.69),
      box(0.05, 0.13, 0.055, DARK).rotateX(0.3).translate(0, -0.03, 0),
      box(0.045, 0.19, 0.075, "#3a414b").rotateX(-0.22).translate(0, -0.06, 0.19),
      box(0.055, 0.1, 0.22, "#4f7f4a").translate(0, 0.06, -0.21),
      box(0.05, 0.05, 0.09, DARK).translate(0, 0.16, 0.12),
      ball(0.016, "#ff4b3a", 1).translate(0, 0.17, 0.17),
      box(0.012, 0.045, 0.012, DARK).translate(0, 0.14, 0.5),
    ],
  },
  smg: {
    muzzle: 0.48,
    parts: () => [
      box(0.075, 0.12, 0.34, "#e8b52c").translate(0, 0.07, 0.09),
      box(0.08, 0.04, 0.36, DARK).translate(0, 0.135, 0.1),
      barrel(0.03, 0.2, DARK).translate(0, 0.08, 0.35),
      box(0.05, 0.13, 0.055, DARK).rotateX(0.25).translate(0, -0.03, 0),
      box(0.045, 0.24, 0.05, "#3a414b").translate(0, -0.08, 0.17),
      box(0.03, 0.03, 0.2, STEEL).translate(0, 0.1, -0.17),
      box(0.05, 0.13, 0.03, STEEL).translate(0, 0.06, -0.27),
      box(0.03, 0.04, 0.03, "#ff5a3a").translate(0, 0.17, 0.02),
    ],
  },
  shotgun: {
    muzzle: 0.8,
    parts: () => [
      box(0.075, 0.1, 0.28, STEEL).translate(0, 0.07, 0.06),
      barrel(0.027, 0.6, DARK).translate(0, 0.1, 0.48),
      barrel(0.022, 0.52, STEEL).translate(0, 0.05, 0.44),
      tube(0.042, 0.042, 0.2, WOOD, 10)
        .rotateX(Math.PI / 2)
        .translate(0, 0.055, 0.38),
      box(0.055, 0.12, 0.3, WOOD).rotateX(0.16).translate(0, 0.02, -0.2),
      box(0.06, 0.14, 0.03, DARK).rotateX(0.16).translate(0, 0, -0.35),
      box(0.045, 0.1, 0.05, WOOD).rotateX(0.35).translate(0, -0.02, -0.03),
      ...[0, 1, 2, 3].map((i) =>
        tube(0.014, 0.014, 0.06, "#e5402f", 6).translate(-0.048, 0.08, -0.03 + i * 0.045),
      ),
    ],
  },
  sniper: {
    muzzle: 1.12,
    parts: () => [
      box(0.07, 0.1, 0.5, "#3f6f8c").translate(0, 0.06, 0.12),
      barrel(0.018, 0.72, DARK).translate(0, 0.09, 0.72),
      box(0.06, 0.05, 0.08, DARK).translate(0, 0.09, 1.08),
      box(0.055, 0.13, 0.3, "#3f6f8c").translate(0, 0.03, -0.25),
      box(0.06, 0.04, 0.16, DARK).translate(0, 0.11, -0.24),
      box(0.05, 0.13, 0.055, DARK).rotateX(0.3).translate(0, -0.04, -0.02),
      barrel(0.036, 0.3, DARK, 14).translate(0, 0.19, 0.1),
      barrel(0.048, 0.08, DARK, 14).translate(0, 0.19, 0.28),
      barrel(0.04, 0.012, "#58d6ff", 14).translate(0, 0.19, 0.325),
      box(0.045, 0.09, 0.09, STEEL).translate(0, -0.01, 0.2),
      box(0.012, 0.16, 0.012, LIGHT).rotateZ(0.4).translate(0.05, -0.02, 0.6),
      box(0.012, 0.16, 0.012, LIGHT).rotateZ(-0.4).translate(-0.05, -0.02, 0.6),
    ],
  },
  rocket: {
    muzzle: 0.86,
    parts: () => [
      barrel(0.085, 1.1, "#5f7a45", 14).translate(0, 0.14, 0.2),
      barrel(0.105, 0.12, "#3f5230", 14).translate(0, 0.14, 0.74),
      barrel(0.1, 0.1, "#3f5230", 14).translate(0, 0.14, -0.34),
      barrel(0.088, 0.05, "#ffd23c", 14).translate(0, 0.14, 0.5),
      box(0.05, 0.14, 0.055, DARK).rotateX(0.2).translate(0, -0.01, 0),
      box(0.05, 0.12, 0.055, DARK).translate(0, 0, 0.3),
      box(0.05, 0.09, 0.12, DARK).translate(-0.1, 0.2, 0.16),
      tube(0.012, 0.075, 0.2, "#e5402f", 12)
        .rotateX(Math.PI / 2)
        .translate(0, 0.14, 0.86),
    ],
  },
};

const cache = new Map<GunId, BufferGeometry>();
const gunGeometry = (gun: GunId): BufferGeometry => {
  const ready = cache.get(gun);
  if (ready) return ready.clone();
  const geometry = merge(MODELS[gun].parts());
  cache.set(gun, geometry);
  return geometry.clone();
};

export const muzzleOf = (gun: GunId) => MODELS[gun].muzzle;

export function createGun(gun: GunId): Mesh<BufferGeometry, MeshLambertMaterial> {
  const mesh = new Mesh(gunGeometry(gun), new MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  return mesh;
}

/** Cả năm khẩu trong tay một người, mỗi lúc chỉ hiện một. */
export class Holster {
  readonly group = new Group();
  private readonly guns = new Map<GunId, Mesh>();
  private shown: GunId | null = null;

  show(gun: GunId): void {
    if (this.shown === gun) return;
    if (this.shown) this.guns.get(this.shown)!.visible = false;
    let mesh = this.guns.get(gun);
    if (!mesh) {
      mesh = createGun(gun);
      this.guns.set(gun, mesh);
      this.group.add(mesh);
    }
    mesh.visible = true;
    this.shown = gun;
  }
}
