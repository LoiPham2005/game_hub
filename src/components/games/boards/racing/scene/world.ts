import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PCFShadowMap,
  type PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { RacingView } from "@/games/racing/logic";
import { heightAt, trackOf, type Track, type TrackId } from "@/games/racing/tracks";
import { Effects } from "./effects";
import { disposeTree } from "./kart";
import { createRoad, spotOn, type Road } from "./road";
import { createScenery, type Scenery } from "./scenery";
import { ball, box, cone, merge, tube } from "./shapes";
import { createBackdrop, createWater } from "./terrain";
import { questionMark } from "./textures";
import { THEMES, type Theme } from "./themes";

const SUN_DISTANCE = 90;
const SHADOW_REACH = 46;

/** Cảnh của một đường đua: trời, đất, đường, cây nhà, đồ trên đường. Xe do `RaceEngine` thêm vào. */
export class World {
  readonly scene = new Scene();
  readonly track: Track;
  readonly theme: Theme;
  readonly effects = new Effects();
  private readonly sky: Group;
  private readonly road: Road;
  private readonly scenery: Scenery;
  private readonly water: ReturnType<typeof createWater> | null;
  private readonly sun: DirectionalLight;
  private readonly boxes: Mesh[] = [];
  private readonly bananas = new Map<number, Mesh>();
  private readonly rockets = new Map<number, Group>();
  private readonly sunOffset: Vector3;

  constructor(
    readonly id: TrackId,
    isDetailed: boolean,
  ) {
    this.track = trackOf(id);
    this.theme = THEMES[id];
    const { fog, sun, ambient } = this.theme;
    this.scene.fog = new Fog(new Color(fog.color), fog.near, fog.far);
    this.scene.background = new Color(this.theme.sky.horizon);

    this.sky = createBackdrop(this.track, this.theme);
    this.road = createRoad(this.track, this.theme);
    this.scenery = createScenery(this.track);
    this.water = id === "bay" ? createWater(this.theme) : null;
    this.scene.add(this.sky, this.road.group, this.scenery.group, this.effects.group);
    if (this.water) this.scene.add(this.water.mesh);

    this.sun = new DirectionalLight(sun.color, sun.power);
    this.sunOffset = new Vector3(...sun.direction).normalize().multiplyScalar(SUN_DISTANCE);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(isDetailed ? 2048 : 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 5,
      far: 220,
    });
    this.scene.add(
      this.sun,
      this.sun.target,
      new HemisphereLight(ambient.sky, ambient.ground, ambient.power),
    );

    const crate = new BoxGeometry(1.5, 1.5, 1.5);
    const wrapping = new MeshBasicMaterial({
      map: questionMark(),
      transparent: true,
      opacity: 0.93,
    });
    this.track.boxes.forEach((_, index) => {
      const mesh = new Mesh(crate, wrapping);
      const { boxSpots, boxLanes } = this.track;
      const row = Math.floor(index / boxLanes.length);
      mesh.position.set(
        ...spotOn(this.track, boxSpots[row]!, boxLanes[index % boxLanes.length], 1.35),
      );
      this.boxes.push(mesh);
      this.scene.add(mesh);
    });
  }

  /** Vị trí hộp quà thứ `index`, để nổ giấy màu đúng chỗ. */
  boxSpot(index: number): [number, number, number] {
    const { x, y, z } = this.boxes[index]!.position;
    return [x, y, z];
  }

  update(view: RacingView, seconds: number, elapsed: number, lead: number): void {
    this.road.animate(seconds);
    this.scenery.animate(seconds);
    this.water?.animate(seconds);
    this.boxes.forEach((mesh, index) => {
      const isReady = view.tick >= view.boxes[index]!;
      const size = mesh.scale.x + ((isReady ? 1 : 0) - mesh.scale.x) * (1 - Math.exp(-9 * elapsed));
      mesh.visible = size > 0.04;
      mesh.scale.setScalar(Math.max(0.001, size));
      mesh.rotation.set(0.35, seconds * 1.7 + index, 0.2);
    });
    this.sync(this.bananas, view.bananas, bananaMesh, (mesh, { id, x, z, at }) => {
      const s = this.nearestHeight(id, x, z);
      // Vừa ném ra thì bay một đoạn ngắn rồi rơi xuống.
      const age = Math.min(1, Math.max(0, (view.tick + lead - at) / 7));
      mesh.position.set(x, s + 0.1 + Math.sin(age * Math.PI) * 1.4, z);
      mesh.rotation.y = seconds * 0.8 + id;
    });
    this.sync(this.rockets, view.rockets, rocketMesh, (group, rocket) => {
      const s = rocket.s + lead * 3.1;
      const [x, y, z] = spotOn(this.track, s, rocket.lateral, 1);
      const [nx, ny, nz] = spotOn(this.track, s + 3, rocket.lateral, 1);
      group.position.set(x, y, z);
      group.lookAt(nx, ny, nz);
      group.rotateZ(seconds * 9);
      this.effects.puff([x, y, z], { color: "#f4efe9", size: 0.8, life: 0.5, spread: 0.6 });
      this.effects.spark([x, y, z], {
        color: "#ff9a3c",
        size: 0.9,
        life: 0.2,
        spread: 1,
        gravity: 0,
      });
    });
    this.effects.update(elapsed);
  }

  /** Bóng đổ chỉ tính quanh chỗ đang nhìn; làm tròn vị trí để mép bóng không rung. */
  follow(x: number, y: number, z: number, camera: PerspectiveCamera): void {
    const snap = (value: number) => Math.round(value / 2) * 2;
    this.sun.target.position.set(snap(x), y, snap(z));
    this.sun.position.copy(this.sun.target.position).add(this.sunOffset);
    this.sky.children[0]!.position.copy(camera.position);
  }

  dropShadows(): void {
    this.sun.castShadow = false;
  }

  dispose(): void {
    disposeTree(this.scene as unknown as Group);
    this.sun.dispose();
  }

  private readonly heights = new Map<number, number>();
  private nearestHeight(id: number, x: number, z: number): number {
    let height = this.heights.get(id);
    if (height === undefined) {
      const { count, step } = this.track;
      let best = Infinity;
      let at = 0;
      for (let i = 0; i < count; i++) {
        const distance = (this.track.x[i]! - x) ** 2 + (this.track.z[i]! - z) ** 2;
        if (distance < best) [best, at] = [distance, i];
      }
      this.heights.set(id, (height = heightAt(this.track, at * step)));
    }
    return height;
  }

  /** Thêm hình cho vật mới, bỏ hình của vật đã biến mất. */
  private sync<Item extends { id: number }, Shape extends Mesh | Group>(
    shapes: Map<number, Shape>,
    items: readonly Item[],
    create: () => Shape,
    move: (shape: Shape, item: Item) => void,
  ): void {
    const alive = new Set(items.map(({ id }) => id));
    for (const [id, shape] of shapes) {
      if (alive.has(id)) continue;
      this.scene.remove(shape);
      disposeTree(shape);
      shapes.delete(id);
    }
    for (const item of items) {
      let shape = shapes.get(item.id);
      if (!shape) {
        shape = create();
        shapes.set(item.id, shape);
        this.scene.add(shape);
      }
      move(shape, item);
    }
  }
}

function bananaMesh(): Mesh {
  const parts = [tube(0.09, 0.14, 0.4, "#7a5a1e", 6).translate(0, 1.02, 0)];
  for (let i = 0; i < 4; i++) {
    const peel = box(0.42, 0.09, 1, i % 2 ? "#ffd92e" : "#ffe45c")
      .rotateX(0.75)
      .translate(0, 0.42, 0.5);
    parts.push(peel.rotateY((i / 4) * Math.PI * 2));
  }
  parts.push(cone(0.34, 0.75, "#ffe98a", 7).translate(0, 0.68, 0));
  const mesh = new Mesh(merge(parts), new MeshPhongMaterial({ vertexColors: true, shininess: 40 }));
  mesh.scale.setScalar(1.25);
  mesh.castShadow = true;
  return mesh;
}

function rocketMesh(): Group {
  const parts = [
    tube(0.3, 0.3, 1.5, "#ffffff", 12).rotateX(Math.PI / 2),
    cone(0.31, 0.7, "#e4342a", 12)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 1.08),
    tube(0.31, 0.31, 0.2, "#e4342a", 12)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.2),
    ball(0.14, "#5ec8ff", 2).translate(0, 0.26, 0.5),
  ];
  for (let i = 0; i < 3; i++) {
    parts.push(
      box(0.07, 0.5, 0.55, "#e4342a")
        .translate(0, 0.42, -0.6)
        .rotateZ((i / 3) * Math.PI * 2),
    );
  }
  const mesh = new Mesh(merge(parts), new MeshPhongMaterial({ vertexColors: true, shininess: 80 }));
  mesh.castShadow = true;
  return new Group().add(mesh);
}

export function createRenderer(): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}
