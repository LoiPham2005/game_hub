import type { MapId } from "@/games/shootout/maps";
import type { Block } from "@/games/shootout/world";
import { ball, box, cone, round, tube } from "../../three/shapes";
import type { Builder } from "./builder";

const CONTAINERS = ["#d9482f", "#2f78c4", "#e8a02c", "#3b9a5f", "#7d8894", "#8d4fb0"];
const PLASTER = ["#f2c14e", "#eeb23a", "#f4d27a"];
const AWNINGS = ["#d8443c", "#2f8f83", "#e58a2b"];

type Draw = (build: Builder, block: Block, map: MapId) => void;

function container(build: Builder, { x, z, w, d, h, tone = 0 }: Block): void {
  const count = Math.round(h / 2.6);
  for (let i = 0; i < count; i++) {
    const color = CONTAINERS[(tone + i * 2) % CONTAINERS.length]!;
    const y = i * 2.6;
    const height = 2.6 - 0.04;
    build.box(x, y, z, w - 0.04, height, d - 0.04, {
      skin: "metal",
      color,
      tile: 2.56,
      shade: 0.7,
    });
    // Trụ góc, gờ và cửa sau.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        build.add(
          box(0.16, height, 0.16, "#3a3f47").translate(
            x + sx * (w / 2 - 0.08),
            y + height / 2,
            z + sz * (d / 2 - 0.08),
          ),
        );
    const isLongX = w > d;
    for (const side of [-1, 1]) {
      const [cx, cz] = isLongX ? [x + side * (w / 2), z] : [x, z + side * (d / 2)];
      for (const at of [-0.55, 0.55]) {
        const bar = tube(0.025, 0.025, 2.2, "#dfe5ea", 6);
        build.add(
          isLongX ? bar.translate(cx, y + 1.3, cz + at) : bar.translate(cx + at, y + 1.3, cz),
        );
      }
    }
  }
}

function crate(build: Builder, { x, z, w, d, h }: Block): void {
  const isStack = h > 1.5;
  const [low, high] = isStack ? [h * 0.56, h * 0.44] : [h, 0];
  build.box(x, 0, z, w, low, d, { skin: "wood", color: "#d9a05b" });
  if (isStack) build.box(x, low, z, w * 0.98, high, d * 0.98, { skin: "wood", color: "#c98c49" });
}

function wall(build: Builder, { x, z, w, d, h }: Block, map: MapId): void {
  if (map === "harbor") {
    build.box(x, 0, z, w, 1.1, d, { skin: "concrete", color: "#b8bec6", tile: 4 });
    build.box(x, 1.1, z, w, h - 1.1, d, { skin: "metal", color: "#5c86a8", tile: 2.6, shade: 0.9 });
    build.box(x, h, z, w + 0.1, 0.14, d + 0.1, {
      skin: "stripes",
      color: "#ffd23c",
      tile: 1.2,
      shade: 1,
    });
  } else if (map === "oldtown") {
    build.box(x, 0, z, w, 0.9, d, { skin: "brick", color: "#a98a6c", tile: 2 });
    build.box(x, 0.9, z, w, h - 0.9, d, {
      skin: "plaster",
      color: "#efb842",
      tile: 5,
      shade: 0.88,
    });
    build.box(x, h, z, w + 0.5, 0.22, d + 0.5, {
      skin: "tiles",
      color: "#a8543a",
      tile: 1.2,
      shade: 1,
    });
  } else {
    build.box(x, 0, z, w, h, d, { skin: "concrete", color: "#7b86ad", tile: 3 });
    build.box(x, h, z, w + 0.1, 0.1, d + 0.1, {
      skin: "concrete",
      color: "#aab4da",
      tile: 3,
      shade: 1,
    });
  }
}

function house(build: Builder, block: Block, map: MapId): void {
  const { x, z, w, d, h, tone = 0 } = block;
  if (map === "rooftop") {
    // Buồng thang máy trên sân thượng.
    build.box(x, 0, z, w, h, d, { skin: "brick", color: "#8f7f9c", tile: 2 });
    build.box(x, h, z, w + 0.3, 0.16, d + 0.3, {
      skin: "concrete",
      color: "#aab4da",
      tile: 3,
      shade: 1,
    });
    for (const side of [-1, 1])
      build.add(
        box(1.1, 2.1, 0.08, "#3d5a80").translate(x, 1.05, z + side * (d / 2 + 0.02)),
        box(0.5, 0.5, 0.1, "#ffd98a").translate(x, 1.6, z + side * (d / 2 + 0.03)),
        box(1.3, 0.1, 0.12, "#2a3a55").translate(x, 2.15, z + side * (d / 2 + 0.03)),
      );
    return;
  }
  build.box(x, 0, z, w, 0.5, d, { skin: "brick", color: "#8b7460", tile: 2 });
  build.box(x, 0.5, z, w - 0.04, h - 0.5, d - 0.04, {
    skin: "plaster",
    color: PLASTER[tone % PLASTER.length]!,
    tile: 4.5,
    shade: 0.82,
  });
  // Mái ngói hai tầng thu dần.
  const roof = (y: number, grow: number) => {
    const top = cone(1, 1, "#b0563a", 4).rotateY(Math.PI / 4);
    build.add(top.scale(((w + grow) / 2) * 1.42, 1.3, ((d + grow) / 2) * 1.42).translate(x, y, z));
  };
  build.box(x, h, z, w + 0.9, 0.16, d + 0.9, {
    skin: "tiles",
    color: "#a04a32",
    tile: 1.4,
    shade: 1,
  });
  roof(h + 0.8, 0.8);
  build.add(ball(0.16, "#e9c46a", 1).translate(x, h + 1.5, z));
  // Cửa gỗ và cửa sổ lá sách trên cả bốn mặt.
  const shutter = ["#2f7f6e", "#2a6fa0", "#7a4a2b"][tone % 3]!;
  for (const [nx, nz, half, long] of [
    [1, 0, w / 2, d],
    [-1, 0, w / 2, d],
    [0, 1, d / 2, w],
    [0, -1, d / 2, w],
  ] as const) {
    const face = (
      across: number,
      y: number,
      width: number,
      height: number,
      deep: number,
      color: string,
    ) => {
      const part = box(nx === 0 ? width : deep, height, nx === 0 ? deep : width, color);
      return part.translate(
        x + nx * (half + deep / 2) + (nx === 0 ? across : 0),
        y,
        z + nz * (half + deep / 2) + (nz === 0 ? across : 0),
      );
    };
    build.add(
      face(0, 1.12, 1.3, 2.2, 0.06, "#6b3f22"),
      face(-0.32, 1.12, 0.56, 2, 0.09, "#8a552f"),
      face(0.32, 1.12, 0.56, 2, 0.09, "#8a552f"),
    );
    for (const side of [-1, 1]) {
      const at = side * long * 0.32;
      build.add(
        face(at, 3.35, 1, 1.2, 0.05, "#4a2f1d"),
        face(at - 0.24, 3.35, 0.44, 1.08, 0.1, shutter),
        face(at + 0.24, 3.35, 0.44, 1.08, 0.1, shutter),
        ...[0, 1, 2, 3].map((i) => face(at, 2.98 + i * 0.25, 0.94, 0.035, 0.12, "#1f4f49")),
      );
      if (tone !== 1) build.add(face(at, 2.62, 1.1, 0.14, 0.24, "#7a4a2b"));
      for (const flower of [-0.36, -0.12, 0.12, 0.36])
        if (tone !== 1)
          build.add(
            ball(0.13, flower > 0 ? "#ff5b8a" : "#57a64a", 1).translate(
              x + nx * (half + 0.18) + (nx === 0 ? at + flower : 0),
              2.8,
              z + nz * (half + 0.18) + (nz === 0 ? at + flower : 0),
            ),
          );
    }
  }
}

function sandbag(build: Builder, { x, z, w, d, h }: Block): void {
  const isLongX = w > d;
  const long = Math.max(w, d);
  const base = h > 1.5 ? 1.6 : 0;
  const rows = Math.round((h - base) / 0.25);
  const count = Math.round(long / 0.55);
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < count; i++) {
      const at = (i + 0.5 - count / 2 + (row % 2 ? 0.24 : 0)) * (long / count);
      const bag = round(0.5, ["#c9b078", "#bda36a", "#d4bd88"][(row + i) % 3]!, 8)
        .scale(isLongX ? 0.62 : Math.min(w, d) * 1.05, 0.29, isLongX ? Math.min(w, d) * 1.05 : 0.62)
        .translate(x + (isLongX ? at : 0), base + 0.125 + row * 0.25, z + (isLongX ? 0 : at));
      build.add(bag);
    }
}

function barrier(build: Builder, { x, z, w, d, h }: Block, map: MapId): void {
  if (map === "rooftop") {
    const base = h > 1.5 ? 0.8 : 0;
    build.box(x, base, z, w, h - base, d, { skin: "metal", color: "#5f6f9e", tile: 1.4 });
    build.box(x, h - 0.1, z, w + 0.06, 0.1, d + 0.06, {
      skin: "stripes",
      color: "#ffd23c",
      tile: 0.8,
      shade: 1,
    });
    return;
  }
  build.box(x, 0, z, w, 0.34, d, { skin: "concrete", color: "#a9afb6", tile: 2 });
  build.box(x, 0.34, z, w - 0.1, h - 0.34, d * 0.62, {
    skin: "stripes",
    color: "#ff8a2a",
    tile: 1,
    shade: 0.9,
  });
}

const DRAWERS: Record<Block["look"], Draw> = {
  wall,
  container,
  crate,
  house,
  sandbag,
  barrier,
  stone: (build, { x, z, w, d, h }, map) => {
    const color = { harbor: "#c3c8ce", oldtown: "#c9a986", rooftop: "#6f7cab" }[map];
    const skin = map === "oldtown" ? "brick" : "concrete";
    build.box(x, 0, z, w, h - 0.12, d, { skin, color, tile: 2 });
    build.box(x, h - 0.12, z, w + 0.04, 0.12, d + 0.04, {
      skin: map === "harbor" ? "stripes" : "concrete",
      color: map === "harbor" ? "#ffd23c" : map === "oldtown" ? "#e2cdb0" : "#aab4da",
      tile: 1.6,
      shade: 1,
    });
    if (w > 3 && d > 3)
      build.box(x, h - 0.02, z, w - 0.5, 0.025, d - 0.5, {
        skin: "concrete",
        color: map === "harbor" ? "#d6dbe0" : map === "oldtown" ? "#dcc4a4" : "#5b679a",
        tile: 2,
        shade: 1,
      });
  },
  step: (build, { x, z, w, d, h }, map) =>
    build.box(x, 0, z, w, h, d, {
      skin: "concrete",
      color: { harbor: "#aeb5bd", oldtown: "#d8bf9d", rooftop: "#8893c0" }[map],
      tile: 2,
      shade: 0.8,
    }),
  stall: (build, { x, z, w, d, h, tone = 0 }) => {
    build.box(x, 0, z, w, h - 0.08, d, { skin: "wood", color: "#b9814a", tile: 1.1 });
    build.add(box(w + 0.14, 0.08, d + 0.14, "#e0b27a").translate(x, h - 0.04, z));
    const isLongX = w > d;
    const long = Math.max(w, d);
    const color = AWNINGS[tone % AWNINGS.length]!;
    // Mái bạt kẻ sọc, đủ cao để không che tầm mắt.
    const stripes = 6;
    for (let i = 0; i < stripes; i++) {
      const at = ((i + 0.5) / stripes - 0.5) * (long + 0.5);
      const strip = box(
        isLongX ? (long + 0.5) / stripes : 1.9,
        0.05,
        isLongX ? 1.9 : (long + 0.5) / stripes,
        i % 2 ? "#fff3dc" : color,
      );
      if (isLongX) strip.rotateX(0.2);
      else strip.rotateZ(0.2);
      build.add(strip.translate(x + (isLongX ? at : 0), 2.62, z + (isLongX ? 0 : at)));
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        build.add(
          tube(0.035, 0.035, 2.6, "#7a4a2b", 6).translate(
            x + sx * (w / 2 - 0.05),
            1.3,
            z + sz * (d / 2 - 0.05),
          ),
        );
    // Hàng bày trên sạp.
    const goods = ["#ff7a2f", "#ffd23c", "#7bc043", "#e8434f"];
    for (let i = 0; i < 14; i++) {
      const at = ((i % 7) / 7 + 0.07 - 0.5) * (long - 0.3);
      const across = i < 7 ? -0.24 : 0.24;
      build.add(
        ball(0.13, goods[Math.floor(i / 2) % 4]!, 1).translate(
          x + (isLongX ? at : across),
          h + 0.1,
          z + (isLongX ? across : at),
        ),
      );
    }
  },
  well: (build, { x, z, w, h }) => {
    // Đài phun nước giữa quảng trường.
    build.add(
      tube(w / 2, w / 2 + 0.05, h * 0.62, "#d2b48f", 20).translate(x, h * 0.31, z),
      tube(w / 2 + 0.1, w / 2 + 0.1, 0.12, "#eadac0", 20).translate(x, h * 0.62, z),
      tube(w / 2 - 0.16, w / 2 - 0.16, 0.05, "#57c7e8", 20).translate(x, h * 0.68, z),
      tube(0.16, 0.28, h, "#eadac0", 10).translate(x, h * 0.6, z),
      tube(0.66, 0.3, 0.2, "#eadac0", 14).translate(x, h + 0.05, z),
      tube(0.58, 0.58, 0.04, "#7fdcf5", 14).translate(x, h + 0.15, z),
      ball(0.16, "#e9c46a", 2).translate(x, h + 0.34, z),
    );
  },
  cooler: (build, { x, z, w, d, h }) => {
    build.box(x, 0.12, z, w, h - 0.12, d, { skin: "vent", color: "#b9c4e6" });
    build.add(box(w * 0.9, 0.12, d * 0.9, "#39436b").translate(x, 0.06, z));
  },
  tank: (build, { x, z, w, h }) => {
    // Bồn nước trên sân thượng.
    build.box(x, 0, z, w, 0.5, w, { skin: "concrete", color: "#6f7cab", tile: 2 });
    build.add(
      tube(w / 2 - 0.05, w / 2 - 0.05, h - 1.1, "#c4703f", 22).translate(x, 0.5 + (h - 1.1) / 2, z),
      ...[0.25, 0.5, 0.75].map((part) =>
        tube(w / 2, w / 2, 0.1, "#5b3320", 22).translate(x, 0.5 + (h - 1.1) * part, z),
      ),
      cone(w / 2 + 0.2, 0.8, "#6e7aa6", 22).translate(x, h - 0.2, z),
    );
  },
  billboard: (build, { x, z, w, d, h }) => {
    build.box(x, 0, z, w, 1.1, d, { skin: "metal", color: "#55639a", tile: 1.4 });
    build.box(x, 1.1, z, w, h - 1.1, d * 0.7, {
      skin: "concrete",
      color: "#2a3260",
      tile: 3,
      shade: 1,
    });
  },
  planter: (build, { x, z, w, d, h }) => {
    build.box(x, 0, z, w, h, d, { skin: "brick", color: "#b06a4a", tile: 1.6 });
    build.add(box(w - 0.2, 0.06, d - 0.2, "#4a3524").translate(x, h, z));
    const long = Math.max(w, d);
    const count = Math.max(1, Math.round(long / 0.7));
    for (let i = 0; i < count; i++) {
      const at = ((i + 0.5) / count - 0.5) * (long - 0.3);
      const [px, pz] = w > d ? [x + at, z] : [x, z + at];
      build.add(
        ball(0.44, "#4f9a45", 1)
          .scale(1, 0.62, 1)
          .translate(px, h + 0.2, pz),
        ball(0.28, "#6fbf55", 1).translate(px + 0.12, h + 0.42, pz + 0.08),
        ball(0.09, i % 2 ? "#ff6fa5" : "#ffd84d", 1).translate(px - 0.16, h + 0.52, pz),
      );
    }
  },
};

export const drawBlock: Draw = (build, block, map) => DRAWERS[block.look](build, block, map);
