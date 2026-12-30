import * as T from "three";
import { distance, type Frame, type Kind, type Point } from "@/games/zombie/logic";
import { createRenderer, disposeTree, softDot } from "../three/kit";
import { prop, rooftop, rescueHelicopter } from "./models";
import { barrel, boot, claw, helmet, jacket, monster, skull, suits, weapon } from "./characters";

const sizes = { walker: 0.94, runner: 0.86, spitter: 0.97, tank: 1.18, boss: 1.83 };
type Burst = Frame["events"][number] & { at: number; from: Point; gun: number };

export function scene(
  host: HTMLDivElement,
  get: () => Frame,
  you: number | null,
  names: () => string[],
) {
  const renderer = createRenderer(),
    world = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 7, -7, 0.1, 110);
  world.background = new T.Color("#091529");
  world.fog = new T.Fog("#102039", 34, 57);
  const sun = new T.DirectionalLight(0xfff1d2, 2.35);
  sun.position.set(-7, 17, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -17,
    right: 17,
    top: 17,
    bottom: -17,
    near: 0.1,
    far: 43,
  });
  sun.shadow.normalBias = 0.022;
  sun.shadow.bias = -0.0003;
  world.add(sun, new T.HemisphereLight(0xb4dbff, 0xe0bdff, 1.64));
  for (const side of [-1, 1]) {
    const lamp = new T.PointLight(side === 1 ? 0xff2755 : 0x27daff, 65, 12);
    lamp.position.set(side * 11, 3, -4);
    world.add(lamp);
  }
  rooftop(world);
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
  const shade = new T.MeshBasicMaterial({
    map: softDot(),
    color: 0x051024,
    opacity: 0.82,
    transparent: true,
    depthWrite: false,
  });
  const chopper = rescueHelicopter();
  world.add(chopper);
  let arrival = 0;
  const pool = new Map<string, T.InstancedMesh>();
  function add(key: string, g: T.BufferGeometry, n: number, mat: T.Material = material) {
    const m = new T.InstancedMesh(g, mat, n);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = mat === material;
    world.add(m);
    pool.set(key, m);
  }
  for (const k of Object.keys(sizes) as Kind[]) {
    add(k, monster(k), 44);
    add(k + "-head", skull(k), 44);
    add(k + "-arm", claw(k), 88);
  }
  get().players.forEach((_, i) => {
    add(
      "circle" + i,
      new T.RingGeometry(i === you ? 0.607 : 0.623, 0.661, 48).rotateX(-Math.PI / 2),
      1,
      new T.MeshBasicMaterial({ color: suits[i] }),
    );
    add("suit" + i, jacket(suits[i]!), 1);
    add("helmet" + i, helmet(suits[i]!), 1);
  });
  for (let g = 0; g < 3; g++) add("gun" + g, weapon(g), 8);
  add("shadow", new T.PlaneGeometry(1.8, 1.45).rotateX(-Math.PI / 2), 52, shade);
  add("leg", boot(), 104);
  add("wall", prop("wall"), 8);
  add("kit", prop("kit"), 5);
  const hud = document.createElement("canvas"),
    ctx = hud.getContext("2d")!;
  host.append(renderer.domElement, hud);
  let width = 0,
    height = 0,
    unit = 1,
    ratio = Math.min(1.7, devicePixelRatio);
  const slope = 0.6,
    reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    unit =
      you === null
        ? Math.min(width / 27, height / 18)
        : Math.min(width / 10, height / 8, Math.max(width / 18.5, height / 13));
    camera.right = width / unit / 2;
    camera.left = -camera.right;
    camera.top = height / unit / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    hud.width = width * ratio;
    hud.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const dummy = new T.Object3D();
  function put(
    key: string,
    x: number,
    y: number,
    z: number,
    aim = 0,
    size = 1,
    tilt = 0,
    roll = 0,
  ) {
    const m = pool.get(key)!;
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, aim, roll, "YXZ");
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    m.setMatrixAt(m.count++, dummy.matrix);
  }
  let prev = get(),
    latest = prev,
    stamp = 0,
    raf = 0,
    last = 0,
    slow = 0;
  const focus = { x: 0, z: 0 },
    fx: Burst[] = [];
  const px = (p: Point) => width / 2 + (p.x - focus.x) * unit;
  const py = (p: Point, h = 0) => height / 2 + ((p.z - focus.z) * slope - h * 0.8) * unit;
  const clip = (v: number, r: number) => Math.min(Math.max(0, r), Math.max(-Math.max(0, r), v));
  function ring(p: Point, r: number, c: string, w = 2, fill = "transparent") {
    ctx.beginPath();
    ctx.ellipse(px(p), py(p), unit * r, unit * r * slope, 0, 0, Math.PI * 2);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  }
  function bar(p: Point, h: number, percent: number, color: string, w: number, label = "") {
    const x = px(p),
      y = py(p, h) - 8;
    ctx.fillStyle = "#071221db";
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y, w * percent, 4);
    if (label) {
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#081626";
      ctx.strokeText(label, x, y - 5);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x, y - 5);
    }
  }
  // Bước chân theo hướng chạy, phần trên có thể quay độc lập để ngắm bắn.
  const strides = new Map<number, number>();
  const fired = new Map<number, number>();
  function draw(now: number) {
    raf = requestAnimationFrame(draw);
    if (!width || !height || document.hidden) return;
    if (now - last > 35 && ++slow > 45 && ratio > 1) {
      ratio = 1;
      resize();
    }
    const dt = Math.min(50, now - last);
    last = now;
    const f = get();
    if (f !== latest) {
      prev = latest;
      latest = f;
      stamp = now;
      for (const e of f.events) {
        const player = f.players[e.seat];
        let from: Point = e;
        if (e.kind === "shot" && player) {
          fired.set(e.seat, now);
          const length = 0.38 + barrel[player.gun]!;
          from = {
            x: player.x + length * Math.sin(player.aim) + 0.16 * Math.cos(player.aim),
            z: player.z + length * Math.cos(player.aim) - 0.16 * Math.sin(player.aim),
          };
        }
        fx.push({ ...e, at: now, from, gun: player?.gun ?? 0 });
      }
    }
    const t = reduce ? 1 : T.MathUtils.clamp((now - stamp) / 100, 0, 1);
    function smooth(p: Point, q = p) {
      return { x: q.x + (p.x - q.x) * t, z: q.z + (p.z - q.z) * t };
    }
    const heroes = f.players.map((p, i) => smooth(p, prev.players[i]));
    const me = you === null ? null : heroes[you];
    focus.x = clip(me?.x ?? 0, 15 - camera.right);
    focus.z = clip(me?.z ?? 0, 13 - camera.top / slope);
    chopper.visible = f.places?.[0] === 1;
    if (chopper.visible) {
      if (!arrival) arrival = now;
      const a = reduce ? 1 : Math.min(1, (now - arrival) / 2250);
      focus.x *= 1 - a;
      focus.z *= 1 - a;
      chopper.position.set(-14 * (1 - a) ** 2, 1.9 + 5 * (1 - a), -0.3);
      chopper.rotation.y = 1.08;
      chopper.children[1]!.rotation.y = reduce ? 0 : now * 0.023;
    }
    camera.position.set(focus.x, 18, focus.z + 24);
    camera.lookAt(focus.x, 0, focus.z);
    for (const m of pool.values()) m.count = 0;
    const clock = reduce ? 0 : now / 1000;
    function gait(
      id: number,
      pos: Point,
      p: Point,
      q: Point,
      aim: number,
      size: number,
      down = false,
    ) {
      const speed = reduce || down ? 0 : Math.min(1, (distance(p, q) * 3.6) / size);
      const phase = (strides.get(id) ?? id) + dt * 0.017 * speed;
      strides.set(id, phase);
      const step = Math.sin(phase) * speed,
        bob = Math.abs(Math.cos(phase)) * 0.069 * speed;
      put("shadow", pos.x, 0.018, pos.z, aim, size);
      const facing = speed > 0 ? Math.atan2(p.x - q.x, p.z - q.z) : aim;
      for (const side of [-1, 1]) {
        const shift = side * 0.157 * size;
        const lift = down ? 0 : Math.max(0, side * Math.cos(phase)) * speed * 0.117;
        put(
          "leg",
          pos.x + shift * Math.cos(facing),
          (0.463 + lift) * size,
          pos.z - shift * Math.sin(facing),
          facing,
          size,
          -step * side * 0.72,
        );
      }
      return { step, bob };
    }
    f.players.forEach((p, i) => {
      const pos = heroes[i]!,
        q = prev.players[i] ?? p;
      const aim = p.hp ? p.aim : 0,
        sin = Math.sin(aim),
        cos = Math.cos(aim);
      const { step, bob } = gait(-1 - i, pos, p, q, aim, 1, !p.hp);
      const recoil = reduce ? 0 : Math.max(0, 1 - (now - (fired.get(i) ?? -1000)) / 155);
      const shift = p.hp ? bob + 0.012 * Math.sin(clock * 4 + i) : -0.37;
      if (p.hp) put("circle" + i, pos.x, 0.026, pos.z);
      put("suit" + i, pos.x, shift, pos.z, aim, 1, 0, -step * 0.049);
      const nod = p.hp ? -0.26 + 0.045 * Math.sin(clock * 3 + i) - recoil * 0.09 : 0.63;
      put(
        "helmet" + i,
        pos.x - 0.054 * sin * recoil,
        1.48 + shift,
        pos.z - 0.054 * cos * recoil,
        aim,
        1,
        nod,
        -step * 0.054,
      );
      const reach = 0.385 - 0.134 * recoil;
      if (p.hp)
        put(
          "gun" + p.gun,
          pos.x + 0.16 * cos + reach * sin,
          0.94 + shift,
          pos.z - 0.16 * sin + reach * cos,
          aim,
          1,
          -0.19 * recoil,
        );
    });
    const before = new Map(prev.foes.map((a) => [a.id, a]));
    const mob = f.foes.map((e) => {
      const q = before.get(e.id) ?? e;
      const pos = smooth(e, q);
      const size = sizes[e.kind],
        aim = e.aim,
        sin = Math.sin(aim),
        cos = Math.cos(aim);
      const { step, bob } = gait(e.id, pos, e, q, aim, size);
      const big = e.kind === "boss" || e.kind === "tank",
        fast = e.kind === "runner";
      const swing = reduce ? 0 : Math.sin(clock * (fast ? 9 : 4.5) + e.id);
      const slash = reduce || q === e ? 0 : Math.max(0, (e.attack - f.time - 5 - t) / 5);
      const lean = (fast ? 0.16 : 0.048) + slash * 0.11;
      put(e.kind, pos.x, bob * size, pos.z, aim, size, lean, step * 0.069);
      const reach = size * (0.139 + lean);
      put(
        e.kind + "-head",
        pos.x + sin * reach,
        size * (1.389 + bob + 0.026 * swing - 0.105 * slash),
        pos.z + cos * reach,
        aim + swing * 0.089,
        size,
        -0.25 + lean,
        step * 0.096 + swing * 0.064,
      );
      for (const side of [-1, 1]) {
        const off = side * (big ? 0.46 : 0.339) * size;
        put(
          e.kind + "-arm",
          pos.x + off * cos + sin * lean,
          (0.925 + bob) * size,
          pos.z - off * sin + cos * lean,
          aim + side * 0.12,
          size,
          step * side * 0.29 + swing * 0.18 - 0.56 * slash,
        );
      }
      return pos;
    });
    for (const id of strides.keys())
      if (id >= 0 && !f.foes.some((e) => e.id === id)) strides.delete(id);
    for (const w of f.walls) put("wall", w.x, 0, w.z, w.aim);
    for (const k of f.kits)
      put("kit", k.x, 0.15 + (reduce ? 0 : 0.08 * Math.sin(now * 0.005)), k.z);
    for (const m of pool.values()) if (m.count) m.instanceMatrix.needsUpdate = true;
    renderer.render(world, camera);
    ctx.clearRect(0, 0, width, height);
    function glow(x: number, y: number, r: number, tint: string) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, tint + "af");
      g.addColorStop(1, tint + "00");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const side of [-1, 1]) {
      for (let i = -12; i <= 12; i += 3) {
        const a = { x: i, z: 9.66 * side },
          b = { x: 12.91 * side, z: i };
        for (const p of Math.abs(i) <= 9 ? [a, b] : [a])
          glow(px(p), py(p, 0.59), unit * 0.52, i === 0 ? "#ff1238" : "#22f7ff");
      }
    }
    for (const k of f.kits) {
      ring(k, 0.64, "#7effb0", 2, "#44ff9f33");
      glow(px(k), py(k, 0.45), unit * 0.85, "#4cffac");
    }
    if (you !== null && f.players[you]!.hp < 35) {
      const shade = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.hypot(width, height) / 2,
      );
      shade.addColorStop(0.5, "#ff345500");
      shade.addColorStop(1, "#ff174960");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
    }
    for (const zone of f.zones) {
      const color = zone.boss ? "#ff425a" : "#cbff36";
      ring(zone, zone.radius, color, 2, color + "38");
      ring(
        zone,
        zone.radius * Math.max(0.02, 1 - (zone.due - f.time) / (zone.boss ? 15 : 12)),
        color,
        3,
      );
    }
    f.foes.forEach((e, i) => {
      if (e.hp < e.max || e.kind === "boss")
        bar(
          mob[i]!,
          sizes[e.kind] * (e.kind === "boss" ? 2.27 : 2.04),
          e.hp / e.max,
          "#fc4661",
          e.kind === "boss" ? 76 : 24,
        );
    });
    for (const w of f.walls) bar(w, 1, w.hp / 120, "#ffb949", 32);
    f.players.forEach((p, i) => {
      const pos = heroes[i]!,
        color = p.hp ? suits[i]! : "#ff355b";
      if (!p.hp) ring(pos, 1.9, color, 2, "#ff4a6830");
      bar(
        pos,
        p.hp ? 2.06 : 1.62,
        p.hp ? p.hp / 100 : p.rescue / 15,
        color,
        40,
        i === you ? "" : (names()[i] ?? "").slice(0, 12),
      );
      if (i === you && p.hp) {
        ctx.beginPath();
        const u = px(pos),
          v = py(pos, 2.06) - 13;
        ctx.moveTo(u, v);
        ctx.lineTo(u - 6, v - 7);
        ctx.lineTo(u + 6, v - 7);
        ctx.closePath();
        ctx.fillStyle = "#fff9a7";
        ctx.fill();
      }
      if (!p.hp) {
        ctx.font = "bold 26px system-ui";
        ctx.fillStyle = "#ffffff";
        ctx.fillText("+", px(pos), py(pos));
      }
    });
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i]!,
        shot = e.kind === "shot",
        k = (now - e.at) / (shot ? 145 : 480);
      if (k >= 1) {
        fx.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - k;
      if (e.kind === "shot") {
        const tint = ["#ffdb6f", "#ff8667", "#58faff"][e.gun]!;
        ctx.beginPath();
        ctx.moveTo(px(e.from), py(e.from, 0.97));
        glow(px(e.from), py(e.from, 0.97), unit * 0.44, tint);
        ctx.lineTo(px(e), py(e, 0.9));
        glow(px(e), py(e, 0.9), unit * 0.42, tint);
        ctx.strokeStyle = tint;
        ctx.lineWidth = e.gun === 2 ? 5 : 2;
        ctx.stroke();
        ctx.strokeStyle = "#fff7d5";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#fff5b6";
        ctx.beginPath();
        ctx.arc(px(e), py(e, 0.9), 4, 0, 7);
        ctx.fill();
      } else {
        const tint = {
          blast: "#ffb337",
          acid: "#b5ff50",
          kill: "#ff5358",
          build: "#ffe47a",
          revive: "#3affcc",
          heal: "#32ffa4",
          smash: "#ff433b",
        }[e.kind];
        const r =
          e.kind === "blast" ? 3.2 : e.kind === "smash" ? 2.75 : e.kind === "acid" ? 1.8 : 0.76;
        ring(e, r * (reduce ? 1 : Math.sqrt(k)), tint, 3, tint + "55");
        if (!reduce)
          for (let j = 0; j < 12; j++) {
            ctx.fillStyle = tint;
            ctx.fillRect(
              px(e) + Math.cos(j * 2.4) * unit * k * r,
              py(e) - unit * Math.sin(k * Math.PI) * 0.85 + Math.sin(j * 2.4) * unit * k * r * 0.8,
              4,
              4,
            );
          }
      }
      ctx.globalAlpha = 1;
    }
    // Ra-đa luôn chỉ cả mái nhà khi máy quay bám theo nhân vật.
    if (me) {
      const w = width < 550 ? 68 : 96,
        h = w * 0.75;
      ctx.fillStyle = "#081523c9";
      ctx.fillRect(width - w - 10, 10, w, h);
      ctx.strokeStyle = "#84e8f8aa";
      ctx.lineWidth = 1;
      ctx.strokeRect(width - w - 10, 10, w, h);
      const dot = (p: Point, c: string, r: number) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(width - 10 - w / 2 + (p.x * w) / 26, 10 + h / 2 + (p.z * h) / 19.5, r, 0, 7);
        ctx.fill();
      };
      for (const e of f.foes) dot(e, "#ff5464", e.kind === "boss" ? 4 : 1.6);
      for (const k of f.kits) dot(k, "#3cff94", 2);
      for (const [i, p] of f.players.entries())
        dot(p, p.hp ? (i === you ? "white" : suits[i]!) : "#ffbe34", i === you ? 3 : 2);
    }
  }
  renderer.compile(world, camera);
  draw(performance.now());
  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    for (const m of pool.values()) m.dispose();
    sun.shadow.dispose();
    disposeTree(world);
    renderer.dispose();
    renderer.domElement.remove();
    hud.remove();
  };
}
