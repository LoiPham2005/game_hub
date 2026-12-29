import {
  AdditiveBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { GIFT_KINDS, type GiftKind, type Mine, type Strike } from "@/games/tanks/battle";
import { BASES, FIELDS, type MapId } from "@/games/tanks/field";
import { STRIKE_TICKS } from "@/games/tanks/logic";
import type { TanksView } from "@/games/tanks/wire";
import type { Effects } from "../../three/effects";
import { createFlag } from "../../three/flag";
import { canvasTexture, disposeTree, softDot } from "../../three/kit";
import { ball, box, cone, merge, tube } from "../../three/shapes";

export const GIFT_COLORS: Record<GiftKind, string> = {
  star: "#ffc61f",
  repair: "#3ecf6a",
  shield: "#38a8ff",
  turbo: "#ff7a2c",
  strike: "#e5352c",
  wall: "#c56b3e",
};
const ICONS: Record<GiftKind, (ctx: CanvasRenderingContext2D) => void> = {
  star: (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const turn = -Math.PI / 2 + (i * Math.PI) / 5;
      const far = i % 2 ? 15 : 35;
      ctx.lineTo(Math.cos(turn) * far, Math.sin(turn) * far);
    }
    ctx.fill();
  },
  repair: (ctx) => {
    ctx.beginPath();
    ctx.roundRect(-11, -32, 22, 64, 5);
    ctx.roundRect(-32, -11, 64, 22, 5);
    ctx.fill();
  },
  shield: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(16, -24, 29, -24);
    ctx.quadraticCurveTo(31, 14, 0, 34);
    ctx.quadraticCurveTo(-31, 14, -29, -24);
    ctx.quadraticCurveTo(-16, -24, 0, -34);
    ctx.fill();
  },
  turbo: (ctx) => {
    ctx.beginPath();
    for (const [x, y] of [
      [9, -36],
      [-22, 6],
      [-3, 6],
      [-9, 36],
      [22, -8],
      [3, -8],
    ] as const)
      ctx.lineTo(x, y);
    ctx.fill();
  },
  strike: (ctx) => {
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, 7);
    ctx.stroke();
    ctx.fillRect(-4, -36, 8, 22);
    ctx.fillRect(-4, 14, 8, 22);
    ctx.fillRect(-36, -4, 22, 8);
    ctx.fillRect(14, -4, 22, 8);
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, 7);
    ctx.fill();
  },
  wall: (ctx) => {
    for (const [x, y, wide] of [
      [-32, -26, 30],
      [2, -26, 30],
      [-32, -8, 14],
      [-14, -8, 28],
      [18, -8, 14],
      [-32, 10, 30],
      [2, 10, 30],
    ] as const) {
      ctx.beginPath();
      ctx.roundRect(x, y, wide, 14, 3);
      ctx.fill();
    }
  },
};
const giftTexture = (kind: GiftKind): Texture =>
  canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(6, 6, 116, 116, 30);
    ctx.fill();
    const shine = ctx.createLinearGradient(0, 14, 0, 114);
    shine.addColorStop(0, `color-mix(in srgb, ${GIFT_COLORS[kind]} 72%, white)`);
    shine.addColorStop(1, GIFT_COLORS[kind]);
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.roundRect(15, 15, 98, 98, 22);
    ctx.fill();
    ctx.translate(64, 64);
    ctx.fillStyle = ctx.strokeStyle = "#ffffff";
    ctx.shadowColor = "rgb(0 0 0 / 0.35)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    ICONS[kind](ctx);
  });

const glow = (color: string, map: Texture | null = null, opacity = 1) =>
  new MeshBasicMaterial({
    color,
    map,
    opacity,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });

/** Quà, mìn, vòng báo bom và hai căn cứ. */
export class Props {
  readonly group = new Group();
  private readonly gifts: { icon: Sprite; ring: Mesh; halo: Mesh; shown: number }[];
  private readonly icons: Record<GiftKind, SpriteMaterial>;
  private readonly mines = new Map<number, Group>();
  private readonly strikes = new Map<number, { zone: Group; bomb: Group }>();
  private readonly bases: {
    group: Group;
    side: number;
    flag: ReturnType<typeof createFlag>;
    isFallen: boolean;
  }[];
  private readonly dot = softDot();

  constructor(
    map: MapId,
    view: Pick<TanksView, "bases" | "mode">,
    private readonly effects: Effects,
  ) {
    this.icons = Object.fromEntries(
      GIFT_KINDS.map((kind) => [
        kind,
        new SpriteMaterial({ map: giftTexture(kind), transparent: true }),
      ]),
    ) as Record<GiftKind, SpriteMaterial>;
    this.gifts = FIELDS[map].pickups.map(({ x, z }) => {
      const icon = new Sprite(this.icons.star);
      const ring = new Mesh(
        new RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2),
        glow("#ffffff", null, 0.8),
      );
      const halo = new Mesh(
        new PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2),
        glow("#ffffff", this.dot, 0.75),
      );
      icon.position.set(x, 1, z);
      ring.position.set(x, 0.05, z);
      halo.position.set(x, 0.04, z);
      this.group.add(icon, ring, halo);
      return { icon, ring, halo, shown: 0 };
    });
    this.bases = view.bases.map(({ side }) => {
      const group = new Group();
      const spot = BASES[side];
      const color = view.mode === "defend" ? "#e7b23c" : side === 0 ? "#e5463b" : "#3b86f0";
      const mesh = new Mesh(bunkerShape(color), new MeshLambertMaterial({ vertexColors: true }));
      mesh.castShadow = mesh.receiveShadow = true;
      const flag = createFlag(
        view.mode === "defend" ? "gold" : side === 0 ? "red" : "blue",
        0.95,
        side,
      );
      flag.mesh.position.set(0.06, 2.35, 0);
      group.add(mesh, flag.mesh);
      group.position.set(spot.x, 0, spot.z);
      this.group.add(group);
      return { group, side, flag, isFallen: false };
    });
  }

  update(view: TanksView, tick: number, seconds: number, elapsed: number): void {
    view.gifts.forEach(({ kind, backAt }, index) => {
      const gift = this.gifts[index]!;
      gift.shown += ((backAt === 0 ? 1 : 0) - gift.shown) * (1 - Math.exp(-elapsed * 12));
      if (backAt === 0) gift.icon.material = this.icons[kind];
      const size = gift.shown * (1.25 + Math.sin(seconds * 3 + index) * 0.06);
      gift.icon.scale.setScalar(Math.max(0.001, size));
      gift.icon.position.y = 1.05 + Math.sin(seconds * 2.2 + index * 1.7) * 0.13;
      gift.ring.visible = gift.halo.visible = gift.shown > 0.05;
      const color = GIFT_COLORS[kind];
      (gift.ring.material as MeshBasicMaterial).color.set(color);
      (gift.halo.material as MeshBasicMaterial).color.set(color);
      gift.ring.scale.setScalar(gift.shown * (1 + Math.sin(seconds * 3 + index) * 0.1));
    });
    this.updateMines(view.mines, view.tick, seconds);
    this.updateStrikes(view.stage === "play" ? view.strikes : [], tick);
    for (const base of this.bases) {
      base.flag.animate(seconds);
      const { health, healthMax } = view.bases.find(({ side }) => side === base.side)!;
      const part = health / healthMax;
      const { x, z } = base.group.position;
      if (part < 0.6 && Math.random() < elapsed * (part < 0.3 ? 26 : 9))
        this.effects.puff(
          [x + (Math.random() - 0.5) * 1.4, 1.2, z + (Math.random() - 0.5)],
          { color: "#3c383d", spread: 0.4, vy: 1.6, size: 0.5, growth: 1.1, life: 1.2, alpha: 0.5 },
          1,
        );
      if (part < 0.3 && Math.random() < elapsed * 20)
        this.effects.spark(
          [x + (Math.random() - 0.5) * 1.5, 0.9, z + (Math.random() - 0.5) * 1.2],
          { color: "#ff8a2c", spread: 0.4, vy: 1.8, size: 0.5, life: 0.45, gravity: -1 },
          1,
        );
      const isFallen = health <= 0;
      if (isFallen === base.isFallen) continue;
      base.isFallen = isFallen;
      base.group.scale.set(1, isFallen ? 0.22 : 1, 1);
      base.flag.mesh.visible = !isFallen;
      base.group.traverse((node) => {
        if (node instanceof Mesh && node.material instanceof MeshLambertMaterial)
          node.material.color.set(isFallen ? "#4a4442" : "#ffffff");
      });
    }
  }

  private updateMines(mines: readonly Mine[], tick: number, seconds: number): void {
    this.keep(this.mines, mines);
    for (const { id, x, z, armedAt } of mines) {
      let model = this.mines.get(id);
      if (!model) {
        model = createMine(this.dot);
        model.position.set(x, 0, z);
        this.mines.set(id, model);
        this.group.add(model);
      }
      const isLit = tick >= armedAt && Math.sin(seconds * 7) > 0;
      model.children[1]!.visible = isLit;
    }
  }

  private updateStrikes(strikes: readonly Strike[], tick: number): void {
    for (const [id, { zone, bomb }] of this.strikes) {
      if (strikes.some((strike) => strike.id === id)) continue;
      for (const each of [zone, bomb]) {
        each.removeFromParent();
        disposeTree(each);
      }
      this.strikes.delete(id);
    }
    for (const { id, x, z, at } of strikes) {
      let model = this.strikes.get(id);
      if (!model) {
        model = { zone: createZone(), bomb: createBomb() };
        model.zone.position.set(x, 0.07, z);
        this.strikes.set(id, model);
        this.group.add(model.zone, model.bomb);
      }
      const left = Math.max(0, at - tick);
      const part = Math.min(1, left / STRIKE_TICKS);
      model.zone.children[1]!.scale.setScalar(0.15 + part * 0.85);
      model.zone.children[0]!.visible = Math.sin(left * 1.1) > -0.4;
      model.bomb.visible = left < 11;
      model.bomb.position.set(x + left * 0.16, 0.4 + left * 1.7, z - left * 0.12);
    }
  }

  private keep(models: Map<number, Group>, things: readonly { id: number }[]): void {
    for (const [id, model] of models) {
      if (things.some((thing) => thing.id === id)) continue;
      model.removeFromParent();
      disposeTree(model);
      models.delete(id);
    }
  }

  dispose(): void {
    // Ảnh quà có thể đang không gắn vào biểu tượng nào, nên dọn riêng.
    for (const icon of Object.values(this.icons)) {
      icon.map?.dispose();
      icon.dispose();
    }
    this.dot.dispose();
  }
}

/** Lô cốt tám cạnh có ngôi sao vàng, cắm cờ trên nóc. */
const bunkerShape = (color: string) =>
  merge([
    tube(1.12, 1.25, 0.5, "#a8adb5", 8)
      .rotateY(Math.PI / 8)
      .translate(0, 0.25, 0),
    tube(0.98, 1.05, 0.5, color, 8)
      .rotateY(Math.PI / 8)
      .translate(0, 0.72, 0),
    tube(1.02, 1.02, 0.1, "#ffffff", 8)
      .rotateY(Math.PI / 8)
      .translate(0, 0.97, 0),
    tube(0.5, 0.72, 0.4, "#c4cad2", 8)
      .rotateY(Math.PI / 8)
      .translate(0, 1.2, 0),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((side) =>
      box(0.1, 0.13, 0.42, "#262b36")
        .translate(0.98, 0.74, 0)
        .rotateY((side * Math.PI) / 4),
    ),
    ...[0, 1, 2, 3, 4].map((point) =>
      cone(0.16, 0.42, "#ffd23c", 4)
        .rotateX(Math.PI / 2)
        .translate(0, 1.42, -0.2)
        .rotateY((point * Math.PI * 2) / 5),
    ),
    tube(0.035, 0.045, 1.5, "#e8e8e8", 8).translate(0, 2.1, 0),
    ball(0.08, "#ffd23c", 1).translate(0, 2.88, 0),
  ]);

function createMine(dot: Texture): Group {
  const group = new Group();
  const body = new Mesh(
    merge([
      tube(0.3, 0.38, 0.12, "#39424f", 12).translate(0, 0.06, 0),
      tube(0.13, 0.15, 0.08, "#e5352c", 10).translate(0, 0.15, 0),
      ...[0, 1, 2, 3].map((side) =>
        box(0.1, 0.06, 0.1, "#ffd23c")
          .translate(0.3, 0.12, 0)
          .rotateY((side * Math.PI) / 2),
      ),
    ]),
    new MeshLambertMaterial({ vertexColors: true }),
  );
  body.castShadow = true;
  const light = new Mesh(
    new PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2).translate(0, 0.24, 0),
    glow("#ff4a3a", dot.clone()),
  );
  group.add(body, light);
  return group;
}

function createZone(): Group {
  const group = new Group();
  const flat = (geometry: RingGeometry, opacity: number) =>
    new Mesh(
      geometry.rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: "#ff2a1f",
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
  group.add(
    flat(new RingGeometry(2.3, 2.6, 48), 0.95),
    flat(new RingGeometry(0.01, 2.4, 48), 0.35),
  );
  return group;
}

function createBomb(): Group {
  const group = new Group();
  group.add(
    new Mesh(
      merge([
        tube(0.26, 0.26, 0.9, "#39424f", 12),
        cone(0.26, 0.5, "#e5352c", 12).rotateX(Math.PI).translate(0, -0.7, 0),
        box(0.75, 0.3, 0.05, "#e5352c").translate(0, 0.5, 0),
        box(0.05, 0.3, 0.75, "#e5352c").translate(0, 0.5, 0),
      ]),
      new MeshLambertMaterial({ vertexColors: true }),
    ),
  );
  return group;
}
