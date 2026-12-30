import * as T from "three";
import { cells, forms, H, W, x, z, type Frame } from "@/games/prophunt/logic";
import { createRenderer, disposeTree } from "../three/kit";
import { market, model } from "./models";

export function scene(host: HTMLDivElement, get: () => Frame) {
  const renderer = createRenderer(),
    world = new T.Scene(),
    camera = new T.OrthographicCamera(-9, 9, 6, -6, 0.1, 90);
  camera.position.set(7, 24, 21);
  camera.lookAt(7, 0, 5);
  const slope = 24 / Math.hypot(24, 16);
  const sun = new T.DirectionalLight(0xffefd0, 2.15);
  sun.position.set(2, 14, 9);
  sun.target.position.set(7, 0, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -11,
    right: 11,
    top: 10,
    bottom: -10,
    near: 0.1,
    far: 36,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0004;
  world.add(sun, sun.target, new T.HemisphereLight(0xfff8ea, 0xffcfde, 1.65));
  const material = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true });
  const base = new T.Mesh(market(), material);
  base.receiveShadow = base.castShadow = true;
  world.add(base);
  const pieces = Array.from({ length: forms.length + 1 }, (_, i) => {
    const m = new T.InstancedMesh(model(i), material, 100);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    world.add(m);
    return m;
  });
  const overlay = document.createElement("canvas"),
    ctx = overlay.getContext("2d")!;
  host.append(renderer.domElement, overlay);
  let portrait = false,
    width = 0,
    height = 0,
    unit = 1,
    ratio = Math.min(1.75, devicePixelRatio);
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    portrait = height > width * 1.12;
    camera.position.set(portrait ? 23 : 7, 24, portrait ? 5 : 21);
    camera.lookAt(7, 0, 5);
    unit = portrait
      ? Math.min(width / 11.5, height / 13.7)
      : Math.min(width / (width < 510 ? 15.4 : 16.8), height / 10.4);
    camera.right = width / unit / 2;
    camera.left = -camera.right;
    camera.top = height / unit / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    overlay.width = width * ratio;
    overlay.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const matrix = new T.Matrix4();
  const px = (i: number) => width / 2 + (portrait ? 5 - z(i) : x(i) - 7) * unit;
  const py = (i: number) => height / 2 + (portrait ? x(i) - 7 : z(i) - 5) * unit * slope;
  function ring(i: number, r: number, color: string, fill = false) {
    ctx.beginPath();
    ctx.ellipse(px(i), py(i), r * unit, r * unit * slope, 0, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.6, unit * 0.047);
    ctx.strokeStyle = color;
    ctx.stroke();
    if (fill) {
      ctx.fillStyle = color + "24";
      ctx.fill();
    }
  }
  // Chỉ nội suy những bước nhìn thấy trên bàn, không cần nhận danh tính vật đang trốn.
  const hops = new Map<number, { from: number; start: number }>();
  let frame = 0,
    previous = get(),
    changed = 0,
    last = 0,
    slow = 0;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (!width || !height || document.hidden) return;
    if (now - last > 32 && ++slow > 35 && ratio > 1) {
      ratio = 1;
      resize();
    }
    last = now;
    const f = get(),
      me = f.me;
    if (previous !== f) {
      changed = now;
      if (!reduced) {
        for (const [k, i] of f.hunters.entries()) {
          const from = previous.hunters[k];
          if (from !== undefined && i !== from) hops.set(i, { from, start: now });
        }
        for (const i of cells)
          if (f.board[i] && f.board[i] !== previous.board[i]) {
            const from = cells.find(
              (j) =>
                previous.board[j] === f.board[i] &&
                !f.board[j] &&
                Math.abs(x(i) - x(j)) + Math.abs(z(i) - z(j)) === 1,
            );
            hops.set(i, { from: from ?? i, start: now });
          }
      }
      previous = f;
    }
    const wave = reduced ? 0 : Math.sin(now / 160);
    for (const m of pieces) m.count = 0;
    function put(kind: number, i: number, y = 0) {
      const m = pieces[kind]!;
      const hop = hops.get(i);
      const t = hop ? Math.min(1, (now - hop.start) / 155) : 1;
      if (hop && t === 1) hops.delete(i);
      const from = hop?.from ?? i,
        bounce = Math.sin(t * Math.PI);
      matrix.makeRotationY(portrait ? Math.PI / 2 : 0);
      matrix.setPosition(
        x(from) + (x(i) - x(from)) * t,
        y + bounce * 0.17,
        z(from) + (z(i) - z(from)) * t,
      );
      m.setMatrixAt(m.count++, matrix);
    }
    for (const i of cells) if (f.board[i]) put(f.board[i], i);
    for (const i of f.hunters) put(0, i, wave * 0.024);
    for (const m of pieces) m.instanceMatrix.needsUpdate = true;
    renderer.render(world, camera);
    ctx.clearRect(0, 0, width, height);
    for (const i of f.checked)
      if (f.board[i]) {
        ctx.fillStyle = "#143947ac";
        ctx.beginPath();
        ctx.arc(px(i), py(i), unit * 0.16, 0, 7);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px(i) - unit * 0.08, py(i));
        ctx.lineTo(px(i), py(i) + unit * 0.06);
        ctx.lineTo(px(i) + unit * 0.09, py(i) - unit * 0.06);
        ctx.stroke();
      }
    for (const i of f.allies) if (i !== me?.at) ring(i, 0.42, "#00efb8");
    for (const i of f.hunters) if (me?.at !== i) ring(i, 0.49, "#ff4632");
    if (me && !me.out && f.board.length) {
      if (me.goal >= 0) ring(me.goal, 0.31, "#ffffff", true);
      if (me.hunter)
        for (const i of cells)
          if (Math.abs(x(i) - x(me.at)) + Math.abs(z(i) - z(me.at)) === 1)
            ring(i, 0.39, "#fff8d2", true);
      ring(me.at, 0.54, "#113346");
      ring(me.at, 0.49, me.ghost > f.time ? "#56faff" : "#fffa54");
      const u = px(me.at),
        v = py(me.at) - unit * (0.81 + wave * 0.04);
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.lineTo(u - unit * 0.22, v - unit * 0.27);
      ctx.lineTo(u + unit * 0.22, v - unit * 0.27);
      ctx.closePath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#362852";
      ctx.stroke();
      ctx.fillStyle = "#fffa54";
      ctx.fill();
    }
    for (const e of f.signals) {
      const age = e.until - f.time - (now - changed) / 100;
      ctx.globalAlpha = Math.max(0, Math.min(1, age / 4));
      if (e.kind === "ping") {
        ctx.fillStyle = "#ffae1755";
        ctx.strokeStyle = "#ff7026";
        ctx.lineWidth = 2;
        const left = px(e.at) - 2.5 * unit,
          top = py(e.at) - (portrait ? 2.5 : 1.5) * unit * slope;
        const w = (portrait ? 4 : 5) * unit,
          h = (portrait ? 5 : 4) * unit * slope;
        ctx.fillRect(left, top, w, h);
        ctx.strokeRect(left, top, w, h);
      } else {
        const color = {
          hit: "#ff3154",
          miss: "#ffffff",
          hot: "#ff3434",
          cold: "#3bcfff",
          scan: "#ffc128",
          smoke: "#bd6aff",
        }[e.kind];
        ring(
          e.at,
          (e.kind === "hit" || e.kind === "miss" || e.kind === "smoke" ? 1.15 : 3) + wave * 0.22,
          color,
          true,
        );
      }
      ctx.globalAlpha = 1;
    }
    if (f.places && !reduced) {
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = ["#ffce45", "#ff5975", "#7afadf", "#fff8d6"][i % 4]!;
        ctx.save();
        ctx.translate(
          (((i * 79) % 101) / 101) * width + Math.sin(now / 320 + i) * 15,
          (i * 137 + now * 0.16) % height,
        );
        ctx.rotate(now / 300 + i);
        ctx.fillRect(-3, -6, 6, 12);
        ctx.restore();
      }
    }
  }
  renderer.compile(world, camera);
  draw(performance.now());
  return {
    direction: (d: number) => (portrait ? (Math.abs(d) === 1 ? -d * W : d / W) : d),
    pick(u: number, v: number) {
      const horizontal = (u - width / 2) / unit,
        vertical = (v - height / 2) / (unit * slope);
      const a = Math.round((portrait ? vertical : horizontal) + 7),
        b = Math.round((portrait ? -horizontal : vertical) + 5);
      return a >= 0 && a < W && b >= 0 && b < H ? a + b * W : -1;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      sun.shadow.dispose();
      for (const m of pieces) m.dispose();
      disposeTree(world);
      renderer.dispose();
      renderer.domElement.remove();
      overlay.remove();
    },
  };
}
