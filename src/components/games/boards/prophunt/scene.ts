import * as T from "three";
import { cells, directions, forms, H, valid, W, x, z, type Frame } from "@/games/prophunt/logic";
import { createRenderer, disposeTree, softDot } from "../three/kit";
import { panda, coat, paw, tail, lens, scarves, expression } from "./detective";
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
  const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69 });
  const pieces: T.InstancedMesh[] = [];
  function batch(geometry: T.BufferGeometry, limit: number, paint: T.Material = matte) {
    const m = new T.InstancedMesh(geometry, paint, limit);
    m.castShadow = m.receiveShadow = paint === matte;
    m.frustumCulled = false;
    m.count = 0;
    pieces.push(m);
    world.add(m);
    return m;
  }
  const props = forms.map((_, i) => batch(model(i + 1), 60));
  const heads = scarves.map((_, n) => batch(panda(n), 1)),
    coats = scarves.map((c) => batch(coat(c), 1));
  const feet = batch(paw(), 8),
    tails = batch(tail(), 4),
    lenses = batch(lens(), 4);
  const mask = new T.MeshBasicMaterial({ vertexColors: true });
  const faces = [batch(expression(false), 8, mask), batch(expression(true), 8, mask)];
  const shade = batch(
    new T.PlaneGeometry(1.22, 1.12).rotateX(-Math.PI / 2),
    64,
    new T.MeshBasicMaterial({
      map: softDot(),
      color: "#5f2217",
      opacity: 0.68,
      transparent: true,
      depthWrite: false,
    }),
  );
  function marker(color: string, inside: number, outside: number, limit: number) {
    return batch(
      new T.RingGeometry(inside, outside, 48).rotateX(-Math.PI / 2),
      limit,
      new T.MeshBasicMaterial({ color }),
    );
  }
  const nearby = marker("#fff9e6", 0.412, 0.456, 4);
  const rim = marker("#153449", 0.445, 0.534, 1),
    you = marker("#fff335", 0.462, 0.513, 1),
    ghost = marker("#29eaff", 0.462, 0.513, 1),
    friend = marker("#0fe9ae", 0.428, 0.462, 8),
    hunter = marker("#fc482e", 0.447, 0.485, 4);
  const dummy = new T.Object3D();
  function put(
    m: T.InstancedMesh,
    u: number,
    y: number,
    v: number,
    yaw: number,
    tilt = 0,
    roll = 0,
    size = 1,
  ) {
    dummy.position.set(u, y, v);
    dummy.rotation.set(tilt, yaw, roll, "YXZ");
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    m.setMatrixAt(m.count++, dummy.matrix);
  }
  // Tâm mặt nạ trên từng vật, tính theo chiều cao và độ nhô về phía máy quay.
  const anchors = [
    [0.955, 0.35],
    [0.861, 0.278],
    [0.85, 0.32],
    [0.916, 0.192],
    [0.655, 0.193],
    [0.769, 0.358],
  ] as const;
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
    const yaw = portrait ? Math.PI / 2 : 0;
    const clock = reduced ? 0 : now / 1000;
    let arrowX = 0,
      arrowY = 0;
    function position(i: number, isHunter: boolean) {
      const hop = hops.get(i),
        t = hop ? T.MathUtils.clamp((now - hop.start) / 176, 0, 1) : 1;
      const from = hop?.from ?? i;
      const u = T.MathUtils.lerp(x(from), x(i), t),
        v = T.MathUtils.lerp(z(from), z(i), t);
      const bounce = Math.sin(t * Math.PI),
        dx = portrait ? z(from) - z(i) : x(i) - x(from);
      const mine = me?.at === i && !me.out;
      if (hop && t === 1) hops.delete(i);
      put(shade, u, 0.013, v, yaw);
      if (mine) {
        put(rim, u, 0.019, v, yaw);
        put(me.ghost > f.time ? ghost : you, u, 0.024, v, yaw);
        arrowX = width / 2 + (portrait ? 5 - v : u - 7) * unit;
        arrowY =
          height / 2 +
          (portrait ? u - 7 : v - 5) * unit * slope -
          unit * ((isHunter ? 1.179 : 0.92) + bounce * 0.13 + wave * 0.025);
      } else if (isHunter) put(hunter, u, 0.022, v, yaw);
      else if (f.allies.includes(i)) put(friend, u, 0.022, v, yaw);
      return { u, v, bounce, dx, t };
    }
    for (const i of cells) {
      const kind = f.board[i];
      if (!kind) continue;
      const { u, v, bounce, dx } = position(i, false);
      const height = bounce * 0.154,
        roll = -dx * bounce * 0.121;
      put(props[kind - 1]!, u, height, v, yaw, 0, roll);
      if (!f.allies.includes(i)) continue;
      const [y, front] = anchors[kind - 1]!;
      const blink = !reduced && (now + i * 93) % 3300 < 138;
      const off = -Math.sin(roll) * y;
      put(
        faces[blink ? 1 : 0]!,
        u + (portrait ? front : off),
        height + y,
        v + (portrait ? -off : front),
        yaw,
        -0.98,
        roll,
        kind === 1 ? 0.9 : 1,
      );
    }
    for (const [n, i] of f.hunters.entries()) {
      const { u, v, bounce, dx, t } = position(i, true);
      const bob = 0.109 * bounce + 0.011 * Math.sin(clock * 3.7 + n);
      const turn = yaw + dx * bounce * 0.41 + 0.084 * Math.sin(clock * 2.1 + n);
      const sin = Math.sin(turn),
        cos = Math.cos(turn);
      put(coats[n]!, u, bob, v, turn, 0, -0.094 * bounce * dx);
      put(
        heads[n]!,
        u + sin * 0.023,
        0.806 + bob,
        v + cos * 0.023,
        turn,
        -0.746 + 0.032 * wave,
        -0.106 * dx * bounce + 0.05 * Math.sin(clock * 2 + n),
      );
      put(
        tails,
        u - sin * 0.125,
        0.193 + bob,
        v - cos * 0.125,
        turn + 0.23 * Math.sin(clock * 4 + n),
      );
      const scan = f.signals.some((e) => e.at === i && e.kind !== "ping");
      const reach = scan ? 0.55 : 0.45;
      put(
        lenses,
        u + 0.335 * cos + reach * sin,
        0.489 + bob + 0.032 * wave + (scan ? 0.147 : 0),
        v - 0.335 * sin + reach * cos,
        turn,
        -0.82,
        -0.148 + 0.087 * wave,
      );
      for (const side of [-1, 1]) {
        const step = Math.sin(t * 2 * Math.PI) * side;
        const forward = 0.105 + 0.128 * step;
        put(
          feet,
          u + side * 0.123 * cos + forward * sin,
          0.108 + 0.079 * Math.max(0, step),
          v - side * 0.123 * sin + forward * cos,
          turn,
          -0.26 * step,
        );
      }
    }
    // Vòng đánh dấu nằm sát đất, không che mặt nhân vật khi các ô sát nhau.
    if (me?.hunter && f.board.length) {
      for (const d of directions) {
        const i = me.at + d;
        if (valid(me.at, i) && !f.hunters.includes(i)) put(nearby, x(i), 0.02, z(i), 0);
      }
    }
    for (const m of pieces) if (m.count) m.instanceMatrix.needsUpdate = true;
    renderer.render(world, camera);
    ctx.clearRect(0, 0, width, height);
    for (const i of f.checked)
      if (f.board[i] && !f.allies.includes(i)) {
        const cx = px(i) + unit * 0.235,
          cy = py(i) - unit * 0.295;
        ctx.fillStyle = "#143947ce";
        ctx.beginPath();
        ctx.arc(cx, cy, unit * 0.16, 0, 7);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - unit * 0.08, cy);
        ctx.lineTo(cx, cy + unit * 0.06);
        ctx.lineTo(cx + unit * 0.09, cy - unit * 0.06);
        ctx.stroke();
      }

    if (me && !me.out && f.board.length) {
      if (me.goal >= 0) ring(me.goal, 0.31, "#ffffff", true);
      const u = arrowX,
        v = Math.max(0.31 * unit, arrowY);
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
