import * as T from "three";
import { seededRng } from "@/games/rng";
import { ball, box, merge } from "../three/shapes";
import { canvasTexture } from "../three/kit";

const steel = "#344158",
  ink = "#142139",
  gold = "#ffb327",
  red = "#f73451";
export function prop(kind: "wall" | "kit") {
  if (kind === "kit")
    return merge([
      box(0.85, 0.53, 0.64, "#e5fffb").translate(0, 0.29, 0),
      box(0.6, 0.04, 0.17, red).translate(0, 0.57, 0),
      box(0.17, 0.04, 0.5, red).translate(0, 0.57, 0),
      box(0.87, 0.14, 0.66, red).translate(0, 0.25, 0),
    ]);
  const a = [box(1.8, 0.84, 0.48, steel).translate(0, 0.46, 0)];
  for (const side of [-1, 1]) {
    a.push(box(0.21, 1, 0.66, ink).translate(side * 0.76, 0.5, 0));
    for (let i = -2; i <= 2; i++)
      a.push(
        box(0.15, 0.58, 0.04, gold)
          .rotateZ(-0.36)
          .translate(i * 0.27, 0.51, side * 0.25),
      );
  }
  return merge(a);
}
function deck() {
  const rng = seededRng(84);
  return canvasTexture(2048, 1536, (c, w, h) => {
    c.fillStyle = "#182934";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 128)
      for (let j = 0; j < h; j += 128) {
        c.fillStyle = ["#415266", "#3d5061", "#405569", "#495968"][Math.floor(rng() * 4)]!;
        c.fillRect(i + 1, j + 1, 126, 126);
        c.fillStyle = "#243342";
        for (const dx of [7, 119]) for (const dy of [7, 119]) c.fillRect(i + dx, j + dy, 3, 3);
      }
    for (let i = 0; i < 43000; i++) {
      c.fillStyle = i % 2 ? "#15233730" : "#a5cce916";
      c.fillRect(rng() * w, rng() * h, rng() * 6, rng() * 3);
    }
    c.translate(w / 2, h / 2);
    c.strokeStyle = "#f9c764";
    c.lineWidth = 12;
    c.strokeRect(-w / 2 + 29, -h / 2 + 29, w - 58, h - 58);
    c.beginPath();
    c.arc(0, 0, 324, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#ceddcf";
    c.font = "900 470px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("H", 0, 19);
    c.lineWidth = 7;
    c.strokeStyle = "#b3e8fa88";
    c.setLineDash([33, 24]);
    c.beginPath();
    c.arc(0, 0, 365, 0, Math.PI * 2);
    c.stroke();
    c.strokeRect(-w / 2 + 110, -h / 2 + 110, w - 220, h - 220);
    c.setLineDash([]);
    for (let side = 0; side < 4; side++) {
      const span = side % 2 ? h : w,
        depth = side % 2 ? w : h;
      c.fillStyle = "#18283b";
      c.fillRect(-230, -depth / 2 + 39, 460, 51);
      for (let i = -210; i < 220; i += 44) {
        c.fillStyle = "#f5b23d";
        c.beginPath();
        c.moveTo(i, -depth / 2 + 43);
        c.lineTo(i + 22, -depth / 2 + 43);
        c.lineTo(i, -depth / 2 + 87);
        c.lineTo(i - 22, -depth / 2 + 87);
        c.fill();
      }
      c.fillStyle = "#bddce2a8";
      c.font = "bold 46px monospace";
      c.fillText("S E C T O R   0" + (side + 1), 0, -depth / 2 + 163);
      for (const k of [-1, 1]) {
        c.fillStyle = "#1d2c3e";
        c.fillRect(k * (span / 2 - 220) - 70, -depth / 2 + 60, 140, 80);
        for (let j = 0; j < 10; j++) {
          c.fillStyle = "#637382";
          c.fillRect(k * (span / 2 - 220) - 64 + j * 13, -depth / 2 + 66, 6, 68);
        }
      }
      c.rotate(Math.PI / 2);
    }
    const shade = c.createRadialGradient(0, 0, 220, 0, 0, 1180);
    shade.addColorStop(0, "#69d6ff0d");
    shade.addColorStop(1, "#070f27a6");
    c.fillStyle = shade;
    c.fillRect(-w / 2, -h / 2, w, h);
  });
}
export function rooftop(world: T.Scene) {
  const floor = new T.Mesh(
    new T.PlaneGeometry(26, 19.5),
    new T.MeshStandardMaterial({ map: deck() }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);
  const rng = seededRng(19),
    a: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = [];
  a.push(box(26, 18, 19.5, ink).translate(0, -9.02, 0));
  for (const side of [-1, 1]) {
    for (let i = -12; i <= 12; i++) {
      const along = Math.abs(i) <= 9;
      for (const axis of along ? [0, 1] : [0]) {
        const x = axis ? side * 12.91 : i,
          z = axis ? i : side * 9.66;
        a.push(box(axis ? 0.17 : 0.97, 0.26, axis ? 0.97 : 0.17, steel).translate(x, 0.12, z));
        if (i % 3 === 0) {
          a.push(box(0.23, 0.56, 0.23, ink).translate(x, 0.28, z));
          lights.push(box(0.19, 0.13, 0.19, i === 0 ? red : "#48f4ff").translate(x, 0.59, z));
        }
      }
    }
  }
  for (let x = -36; x <= 36; x += 4)
    for (let z = -32; z <= 32; z += 4) {
      if (Math.abs(x) < 16 && Math.abs(z) < 12) continue;
      const top = -3 - rng() * 12;
      a.push(
        box(3.6, 22, 3.6, ["#263859", "#142840", "#273047"][Math.floor(rng() * 3)]!).translate(
          x,
          top - 11,
          z,
        ),
        box(1.5, 0.54, 1.5, steel).translate(x, top + 0.2, z),
      );
      for (let i = 0; i < 6; i++) {
        lights.push(
          box(2.9, 0.17, 0.05, rng() < 0.4 ? "#ed9960" : "#43bbd0").translate(
            x,
            top - 1 - i * 1.3,
            z + 1.81,
          ),
        );
      }
      lights.push(box(0.14, 0.14, 0.14, red).translate(x + 1.3, top + 0.07, z));
    }
  const rim = new T.Mesh(merge(a), new T.MeshStandardMaterial({ vertexColors: true }));
  rim.castShadow = true;
  world.add(rim, new T.Mesh(merge(lights), new T.MeshBasicMaterial({ vertexColors: true })));
}

export function rescueHelicopter() {
  const group = new T.Group();
  const paint = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true });
  const body = [
    ball(1.05, "#f5d079").scale(1, 0.95, 1.82),
    ball(0.88, "#40779a").scale(1, 0.87, 1.3).translate(0, 0.13, 0.73),
    box(0.24, 0.28, 3.2, red).translate(0, 0.25, -2.55),
    box(0.15, 1.25, 0.56, gold).rotateX(-0.43).translate(0, 0.61, -4.03),
    box(1.65, 0.12, 0.47, ink).translate(0, 0.35, -3.52),
    box(0.18, 0.54, 0.18, steel).translate(0, 1, 0),
    box(0.09, 1.35, 0.08, ink).translate(0, 0.08, 1.84),
  ];
  for (const side of [-1, 1]) {
    body.push(
      box(0.12, 0.12, 2.8, ink).translate(side * 0.86, -1.1, 0),
      box(0.1, 1.12, 1.14, "#e4e9ea").translate(side * 0.93, -0.02, -0.26),
      box(0.13, 0.22, 0.75, red).translate(side * 0.94, 0, -0.26),
      box(0.13, 0.75, 0.22, red).translate(side * 0.94, 0, -0.26),
      ball(0.12, "#fffcc3").translate(side * 0.47, -0.3, 1.53),
    );
    for (const d of [-0.74, 0.74])
      body.push(
        box(0.09, 0.78, 0.1, steel)
          .rotateZ(side * 0.33)
          .translate(side * 0.77, -0.77, d),
      );
  }
  const cabin = new T.Mesh(merge(body), paint),
    rotor = new T.Mesh(
      merge([box(6.7, 0.065, 0.2, ink), box(0.2, 0.065, 6.7, ink), ball(0.2, red)]),
      paint,
    );
  rotor.position.y = 1.29;
  cabin.castShadow = rotor.castShadow = true;
  group.add(cabin, rotor);
  return group;
}
