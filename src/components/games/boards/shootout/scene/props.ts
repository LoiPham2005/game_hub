import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  CylinderGeometry,
  type Object3D,
  RingGeometry,
} from "three";
import { ARENAS, BARREL_HEIGHT, type MapId, type PickupKind } from "@/games/shootout/maps";
import type { ShootoutView } from "@/games/shootout/wire";
import { floorAt } from "@/games/shootout/world";
import { ball, box, faceted, merge, round, tube } from "../../three/shapes";
import { createGun } from "./guns";

export const PICKUP_COLORS: Record<PickupKind, string> = {
  smg: "#ffd23c",
  shotgun: "#ff9a3c",
  sniper: "#5fd0ff",
  rocket: "#ff5a4a",
  medkit: "#5ee08a",
  armor: "#5a9bff",
  grenades: "#b7d23c",
  power: "#c07bff",
};

const lambert = (parts: Parameters<typeof merge>[0]) =>
  new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));

function itemModel(kind: PickupKind): Object3D {
  if (kind === "smg" || kind === "shotgun" || kind === "sniper" || kind === "rocket") {
    const gun = createGun(kind);
    gun.scale.setScalar(1.35);
    gun.rotation.x = -0.25;
    gun.position.z = -0.25;
    const holder = new Group();
    holder.add(gun);
    return holder;
  }
  if (kind === "medkit")
    return lambert([
      box(0.56, 0.38, 0.26, "#ffffff"),
      box(0.3, 0.09, 0.28, "#e8343a"),
      box(0.09, 0.3, 0.28, "#e8343a"),
      box(0.2, 0.07, 0.07, "#c9d1d9").translate(0, 0.23, 0),
    ]);
  if (kind === "armor")
    return lambert([
      box(0.46, 0.44, 0.2, "#3f7fe8"),
      box(0.34, 0.26, 0.24, "#8fc0ff"),
      box(0.14, 0.2, 0.18, "#3f7fe8").translate(0.2, 0.28, 0),
      box(0.14, 0.2, 0.18, "#3f7fe8").translate(-0.2, 0.28, 0),
    ]);
  if (kind === "grenades")
    return lambert(
      [-0.18, 0, 0.18].flatMap((x, i) =>
        grenadeParts().map((part) => part.translate(x, i % 2 ? 0.1 : 0, 0)),
      ),
    );
  return new Mesh(
    faceted(ball(0.32, "#d6a2ff", 1)),
    new MeshLambertMaterial({
      vertexColors: true,
      emissive: new Color("#8a2cff"),
      emissiveIntensity: 0.9,
    }),
  );
}

const grenadeParts = () => [
  round(0.11, "#5f7a35", 10).scale(1, 1.2, 1),
  tube(0.045, 0.045, 0.07, "#59636f", 8).translate(0, 0.15, 0),
  box(0.03, 0.14, 0.05, "#c9d1d9").rotateZ(-0.4).translate(0.07, 0.13, 0),
];

export function createShellModel(kind: "rocket" | "grenade"): Mesh {
  if (kind === "grenade") return lambert(grenadeParts());
  return lambert([
    tube(0.07, 0.07, 0.42, "#e9edf1", 10).rotateX(Math.PI / 2),
    tube(0.005, 0.07, 0.16, "#e5402f", 10)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.29),
    box(0.24, 0.02, 0.12, "#e5402f").translate(0, 0, -0.18),
    box(0.02, 0.24, 0.12, "#e5402f").translate(0, 0, -0.18),
  ]);
}

function barrelModel(): Mesh {
  return lambert([
    tube(0.36, 0.36, BARREL_HEIGHT, "#d9322b", 18).translate(0, BARREL_HEIGHT / 2, 0),
    ...[0.06, 0.38, 0.72, 1.06].map((y) =>
      tube(0.385, 0.385, 0.05, "#8f1d1a", 18).translate(0, y, 0),
    ),
    tube(0.3, 0.3, 0.02, "#4a1210", 18).translate(0, BARREL_HEIGHT, 0),
    ...[0, 1, 2].flatMap((i) => {
      const turn = (i * Math.PI * 2) / 3;
      return [
        box(0.3, 0.3, 0.02, "#ffd23c")
          .rotateZ(Math.PI / 4)
          .translate(0, 0.55, 0.375)
          .rotateY(turn),
        box(0.09, 0.17, 0.02, "#2a1010").translate(0, 0.56, 0.387).rotateY(turn),
      ];
    }),
  ]);
}

/** Vật phẩm trên bệ sáng và thùng xăng. */
export class Props {
  readonly group = new Group();
  private readonly pickups: {
    item: Object3D;
    ring: Mesh<RingGeometry, MeshBasicMaterial>;
    beam: Mesh<CylinderGeometry, MeshBasicMaterial>;
    floor: number;
    pop: number;
  }[];
  private readonly barrels: Mesh[];

  constructor(map: MapId) {
    const { pickups, barrels, blocks } = ARENAS[map];
    this.pickups = pickups.map(({ kind, x, z }) => {
      const color = PICKUP_COLORS[kind];
      const floor = floorAt(blocks, x, z, 0.1, 9);
      const holder = new Group();
      holder.position.set(x, floor, z);
      const item = itemModel(kind);
      const ring = new Mesh(
        new RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
      );
      ring.position.y = 0.05;
      const beam = new Mesh(
        new CylinderGeometry(0.62, 0.62, 1.5, 24, 1, true).translate(0, 0.75, 0),
        new MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.13,
          side: DoubleSide,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      holder.add(item, ring, beam);
      this.group.add(holder);
      return { item, ring, beam, floor, pop: 1 };
    });
    this.barrels = barrels.map(({ x, z }) => {
      const barrel = barrelModel();
      barrel.position.set(x, 0, z);
      barrel.castShadow = barrel.receiveShadow = true;
      this.group.add(barrel);
      return barrel;
    });
  }

  update(view: ShootoutView, seconds: number, elapsed: number): void {
    this.pickups.forEach(({ item, ring, beam }, index) => {
      const pickup = this.pickups[index]!;
      const isReady = view.pickups[index] === 0;
      pickup.pop += ((isReady ? 1 : 0) - pickup.pop) * Math.min(1, elapsed * 9);
      item.visible = pickup.pop > 0.03;
      item.scale.setScalar(pickup.pop);
      item.position.y = 0.82 + Math.sin(seconds * 2.2 + index) * 0.09;
      item.rotation.y = seconds * 1.3 + index;
      ring.material.opacity = 0.2 + pickup.pop * 0.6;
      ring.scale.setScalar(isReady ? 1 + Math.sin(seconds * 3 + index) * 0.05 : 0.8);
      beam.visible = isReady;
    });
    this.barrels.forEach((barrel, index) => {
      barrel.visible = view.barrels[index]!.backAt === 0;
    });
  }
}
