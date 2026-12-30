import {
  AmbientLight,
  DirectionalLight,
  Fog,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
} from "three";
import { seededRng } from "@/games/rng";
import { target, type Frame } from "@/games/archery/logic";
import { box, cone, tube, ball } from "../three/shapes";
import { Sculpt } from "../three/sculpt";
import { createSky } from "../three/sky";
import { createRenderer, disposeTree } from "../three/kit";
import { createFlag } from "../three/flag";
import type { Size } from "../contest";

export const scale = (w: number, h: number, d: number) =>
  Math.min(w / 4.35, h / 4.85) * (1.13 - (d - 18) * 0.022);
function woodland(wild: boolean) {
  const s = new Sculpt(),
    rng = seededRng(2423);
  const grass = wild ? "#709981" : "#89bf55";
  s.add(box(140, 0.2, 130, grass), 0, -1.84, 0);
  s.add(box(4.5, 0.02, 42, wild ? "#c5a682" : "#e0c173"), 0, -1.73, 14);
  for (let i = -3; i < 32; i += 3) {
    s.add(box(4.5, 0.012, 0.045, "#fff3c9"), 0, -1.71, i);
    for (const sign of [-1, 1]) {
      s.add(box(0.08, 0.09, 3, "#845044"), sign * 2.25, -1.7, i);
      s.add(box(0.12, 0.32, 0.12, "#a46541"), sign * 2.26, -1.6, i);
      s.add(box(0.135, 0.065, 0.135, "#ffe1a0"), sign * 2.26, -1.45, i);
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = i * 5 - 60,
      y = 3.3 + rng() * 3.9,
      z = -43 + rng() * 12;
    s.add(cone(6.4, y, wild ? "#60638e" : "#53939a"), x, y * 0.5 - 2, z);
    s.add(cone(1.84, y * 0.286, "#fff3ed"), x, y * 0.857 - 1.96, z);
  }
  for (let i = 0; i < 119; i++) {
    const x = (i % 2 ? 1 : -1) * (4 + rng() * 30),
      z = -30 + rng() * 58,
      h = 2 + rng() * 6;
    s.add(tube(0.12, 0.27, h * 0.67, "#75493a"), x, h * 0.33 - 1.74, z);
    for (let j = 0; j < 3; j++)
      s.add(
        cone(
          h * (0.27 - j * 0.044),
          h * 0.5,
          (wild ? ["#344975", "#365975", "#437783"] : ["#196659", "#22845f", "#3da560"])[j]!,
        ),
        x,
        h * (0.42 + j * 0.19) - 1.74,
        z,
      );
  }
  for (let j = 0; j < 28; j++) {
    const x = (j % 2 ? 1 : -1) * (1.7 + rng() * 6),
      z = -4 - rng() * 12,
      h = 1.1 + rng() * 2.7;
    s.add(tube(0.055, 0.1, h * 0.55, "#824b3d"), x, h * 0.26 - 1.74, z);
    for (let layer = 0; layer < 3; layer++) {
      s.add(
        cone(
          h * (0.22 - 0.039 * layer),
          h * 0.49,
          (wild ? ["#384b69", "#445d7b", "#5b7b94"] : ["#196243", "#209056", "#54b354"])[layer]!,
        ),
        x,
        h * (0.39 + layer * 0.18) - 1.74,
        z,
      );
    }
  }
  for (let i = 0; i < 175; i++) {
    const x = (i % 2 ? 1 : -1) * (2.5 + rng() * 10),
      z = -6 + rng() * 30;
    if (i % 3 === 0) s.add(ball(0.24 + rng() * 0.5, i % 2 ? "#c5ae84" : "#a89a86", 0), x, -1.72, z);
    else s.add(cone(0.2, 0.4 + rng() * 0.4, i % 4 === 1 ? "#ffb956" : "#58904a", 5), x, -1.53, z);
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = i * 6 - 4,
        x = d * 3.65;
      s.add(tube(0.09, 0.12, 3.8, "#703534"), x, 0.14, z);
      s.add(tube(0.17, 0.14, 0.18, "#ffbb32"), x, 2.08, z);
      s.add(box(0.94, 1.6, 0.05, wild ? "#5652bc" : "#bd2f3e"), x, 0.95, z);
      s.add(box(0.78, 0.74, 0.07, "#ffc85d").scale(0.62, 0.62, 1).rotateZ(0.785), x, 1.05, z);
      s.add(box(0.26, 0.26, 0.09, "#fff7cb").rotateZ(0.785), x, 1.05, z);
      s.add(box(1.18, 0.12, 0.13, "#c48e42"), x, 1.82, z);
    }
  }
  return s.build();
}
function bullseye() {
  const s = new Sculpt();
  for (const d of [-1, 1])
    s.add(box(0.14, 2.32, 0.17, "#784121").rotateZ(d * 0.36), d * 0.43, -0.95, -0.17);
  const rings = [
    "#603629",
    "#df9d50",
    "#fff9dd",
    "#ece8cd",
    "#25283a",
    "#393e56",
    "#078edc",
    "#30acee",
    "#db3141",
    "#ff4a4a",
    "#ffb510",
    "#ffe65b",
  ];
  rings.forEach((color, i) => {
    const radius = i === 0 ? 1.11 : i === 1 ? 1.06 : (12 - i) * 0.1;
    s.add(
      tube(radius, radius, i === 0 ? 0.23 : 0.015, color, 72).rotateX(Math.PI / 2),
      0,
      0,
      i === 0 ? -0.15 : (i - 11) * 0.003,
    );
  });
  s.add(box(0.055, 0.009, 0.014, "#24202d"));
  s.add(box(0.009, 0.055, 0.014, "#24202d"));
  return s.build();
}
export function range(canvas: HTMLCanvasElement, wild: boolean) {
  const renderer = createRenderer(),
    scene = new Scene(),
    camera = new PerspectiveCamera(25, 1, 0.045, 140);
  const day = { top: "#138dfa", middle: "#3394f7", horizon: "#b6edff" },
    dusk = { top: "#373f7b", middle: "#926daf", horizon: "#ffa66b" };
  scene.fog = new Fog(wild ? "#e09eb0" : "#b3e7f1", 32, 88);
  scene.add(
    createSky({
      sky: wild ? dusk : day,
      sun: { color: "#ffedb7", direction: [0.092, 0.091, -1] },
      isNight: wild,
    }),
  );
  const light = new DirectionalLight("#ffedcd", 2.2);
  light.position.set(-6, 9, 5);
  scene.add(light, new AmbientLight("#e3efff", 1.6));
  const mat = new MeshLambertMaterial({ vertexColors: true }),
    flat = new MeshBasicMaterial({ vertexColors: true });
  scene.add(new Mesh(woodland(wild), mat));
  const board = new Mesh(bullseye(), flat);
  const shade = new Mesh(ball(1, "#6c7044", 2).scale(1.23, 0.009, 0.45), mat);
  scene.add(shade);
  scene.add(board);
  const flag = createFlag("red", 0.46, 0);
  flag.mesh.position.set(-1.6, 1.39, 0.1);
  const pole = new Mesh(tube(0.028, 0.032, 3.42, "#774631"), mat);
  pole.position.set(-1.6, -0.04, 0.1);
  scene.add(flag.mesh, pole);
  const bolt = new Group();
  const a = new Sculpt();
  a.add(tube(0.016, 0.025, 1.18, "#482932").rotateX(Math.PI / 2), 0, 0, 0.59);
  a.add(cone(0.052, 0.13, "#96adc1").rotateX(-Math.PI / 2), 0, 0, 0.035);
  for (let j = 0; j < 3; j++)
    a.add(
      box(0.018, 0.138, 0.26, j === 0 ? "#f34344" : "#fff5ce").rotateZ((j * Math.PI) / 3),
      0,
      0,
      1.04,
    );
  bolt.add(new Mesh(a.build(), flat));
  scene.add(bolt);
  renderer.compile(scene, camera);
  canvas.before(renderer.domElement);
  let lastW = 0,
    lastH = 0,
    ratio = Math.min(1.7, devicePixelRatio),
    last = 0,
    slow = 0;
  function render(f: Frame, i: number, s: Size, time: number) {
    const { w, h, now, reduced } = s;
    if (now - last > 0.04 && now - last < 0.25 && ratio > 1 && ++slow > 20) {
      ratio = 1;
      lastW = 0;
    }
    last = now;
    if (w !== lastW || h !== lastH) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      lastW = w;
      lastH = h;
    }
    const d = f.distance,
      shot = f.players[i]!.shot;
    const u = shot?.duration ? Math.min(1, Math.max(0, (time - shot.at) / shot.duration)) : 0;
    const loc = target(f, shot && u >= 1 ? shot.at + shot.duration : time);
    board.position.set(loc.x, loc.y, 0);
    shade.position.set(loc.x + 0.14, -1.702, -0.04);
    flag.mesh.rotation.y = f.wind < 0 ? Math.PI : 0;
    flag.mesh.scale.x = 0.3 + Math.abs(f.wind) * 0.18;
    flag.animate(reduced ? 0 : now);
    bolt.visible = !!shot?.duration;
    if (shot) {
      bolt.position.set(
        shot.x * u - shot.drift * u * (1 - u),
        shot.y * u + shot.drop * u * (1 - u),
        d * (1 - u) + 0.006,
      );
      bolt.rotation.set(
        (shot.y + shot.drop * (1 - 2 * u)) / d,
        -(shot.x + shot.drift * (2 * u - 1)) / d,
        0,
      );
    }
    const zoom = reduced ? 0 : u * u * 0.38;
    camera.position.set(loc.x * zoom, loc.y * zoom, d * (1 - zoom));
    camera.fov = (2 * Math.atan(h / (2 * scale(w, h, d) * d)) * 180) / Math.PI;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    render,
    dispose: () => {
      if (flag.mesh.material instanceof ShaderMaterial) {
        const map: unknown = flag.mesh.material.uniforms.map?.value;
        if (map instanceof Texture) map.dispose();
      }
      disposeTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
