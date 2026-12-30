import type { Kind } from "@/games/zombie/logic";
import { bevel, gradient, oval, rim, Sculpt } from "../three/sculpt";
import { box, cone, tube } from "../three/shapes";

const ink = "#11172b",
  navy = "#23314b",
  steel = "#617994",
  gold = "#ffb328",
  white = "#fcfff2",
  scarlet = "#ff362e";
const sides = [-1, 1];

export const suits = [
  "#21e7ff",
  "#ffb521",
  "#c483ff",
  "#58f390",
  "#ff5874",
  "#659eff",
  "#ff7737",
  "#ff9adf",
];

// Vành giáp màu theo ghế, kính xanh đậm phản sáng và đèn hai bên tai.
export function helmet(color: string) {
  const h = new Sculpt();
  h.add(gradient(bevel(0.838, 0.61, 0.719, 0.282, navy), ink, "#576786"));
  h.add(bevel(0.903, 0.458, 0.842, 0.214, color), 0, 0.166, -0.016);
  h.add(bevel(0.215, 0.087, 0.6, 0.04, navy).rotateX(-0.04), 0, 0.395, -0.014);
  for (const i of [-1, 0, 1]) h.add(box(0.127, 0.014, 0.044, steel), 0, 0.444, i * 0.103);
  // Kính nhô ra và ôm qua hai thái dương.
  h.add(bevel(0.895, 0.448, 0.51, 0.194, ink), 0, 0.012, 0.169);
  h.add(gradient(bevel(0.805, 0.337, 0.438, 0.159, navy), "#031529", "#0873a7"), 0, 0.034, 0.229);
  h.add(bevel(0.46, 0.027, 0.024, 0.011, "#5bdfff"), 0, 0.166, 0.432);
  for (const s of sides) {
    h.add(bevel(0.209, 0.092, 0.047, 0.031, "#94ffff").rotateZ(s * 0.22), s * 0.16, 0.024, 0.449);
    h.add(bevel(0.189, 0.035, 0.052, 0.016, white).rotateZ(s * 0.22), s * 0.16, 0.037, 0.453);
    h.add(oval(0.087, 0.167, 0.168, ink), s * 0.423, -0.035, 0);
    h.add(oval(0.076, 0.124, 0.123, color), s * 0.456, -0.023, 0);
    h.add(oval(0.025, 0.066, 0.065, white), s * 0.517, -0.023, 0);
    h.add(bevel(0.115, 0.12, 0.25, 0.045, navy).rotateZ(-s * 0.43), s * 0.266, -0.206, 0.249);
  }
  h.add(bevel(0.34, 0.16, 0.18, 0.07, steel), 0, -0.23, 0.323);
  for (let i = -1; i <= 1; i++) h.add(box(0.039, 0.096, 0.02, ink), i * 0.073, -0.23, 0.414);
  h.add(bevel(0.324, 0.082, 0.045, 0.022, ink), 0, 0.05, -0.393);
  h.add(box(0.226, 0.029, 0.014, color), 0, 0.05, -0.418);
  return h.build();
}
export function jacket(color: string) {
  const a = new Sculpt();
  a.add(bevel(0.54, 0.555, 0.418, 0.149, navy), 0, 0.762, 0);
  a.add(bevel(0.585, 0.18, 0.446, 0.082, ink), 0, 0.545, 0);
  a.add(bevel(0.176, 0.121, 0.041, 0.02, gold), 0, 0.544, 0.218);
  a.add(bevel(0.45, 0.43, 0.219, 0.076, ink), 0, 0.799, -0.239);
  a.add(bevel(0.31, 0.285, 0.09, 0.042, steel), 0, 0.809, -0.331);
  a.add(bevel(0.22, 0.113, 0.06, 0.025, color), 0, 0.865, -0.361);
  for (const s of sides) {
    a.add(bevel(0.22, 0.24, 0.078, 0.034, color).rotateZ(s * 0.19), s * 0.101, 0.854, 0.195);
    a.add(bevel(0.102, 0.18, 0.145, 0.025, "#856548"), s * 0.295, 0.569, 0.049);
    a.add(oval(0.169, 0.179, 0.192, color), s * 0.337, 0.94, 0.013);
    a.add(oval(0.126, 0.131, 0.239, ink).rotateX(0.31), s * 0.352, 0.825, 0.164);
    a.add(oval(0.129, 0.131, 0.146, steel), s * 0.307, 0.768, 0.335);
    if (s < 0) {
      a.add(oval(0.132, 0.118, 0.279, navy).rotateY(0.742), -0.179, 0.796, 0.499);
      a.add(oval(0.128, 0.132, 0.146, ink), -0.004, 0.838, 0.657);
    } else a.add(oval(0.126, 0.131, 0.154, ink), 0.261, 0.815, 0.427);
  }
  a.add(oval(0.377, 0.124, 0.322, scarlet), 0, 1.065, -0.002);
  a.add(
    bevel(0.195, 0.437, 0.098, 0.046, "#e52b29").rotateX(0.47).rotateZ(-0.44),
    -0.296,
    0.883,
    -0.34,
  );
  a.add(bevel(0.127, 0.317, 0.07, 0.03, gold).rotateX(0.82).rotateZ(-0.2), -0.205, 0.907, -0.364);
  return a.build();
}
export function weapon(gun: number) {
  const w = new Sculpt(),
    tint = [gold, "#ff5939", "#53fcff"][gun]!;
  w.add(bevel(0.22, 0.26, 0.52, 0.045, ink), 0, 0, 0.21);
  w.add(bevel(0.23, 0.189, 0.39, 0.042, steel), 0, 0.041, 0.207);
  w.add(bevel(0.108, 0.23, 0.147, 0.026, navy).rotateX(-0.23), 0, -0.14, 0.233);
  w.add(bevel(0.236, 0.052, 0.26, 0.02, tint), 0, 0.056, 0.254);
  if (gun === 1) {
    // Hai nòng và tay bơm.
    for (const s of sides)
      w.add(tube(0.089, 0.089, 0.535, navy, 12).rotateX(Math.PI / 2), s * 0.087, 0.044, 0.571);
    w.add(bevel(0.32, 0.114, 0.27, 0.038, tint), 0, -0.025, 0.565);
    w.add(bevel(0.396, 0.218, 0.083, 0.035, ink), 0, 0.032, 0.816);
    for (const s of sides) w.add(rim(0.065, 0.014, steel), s * 0.088, 0.041, 0.863);
  } else {
    const long = gun === 2;
    w.add(tube(0.063, 0.063, long ? 0.95 : 0.647, ink).rotateX(Math.PI / 2), 0, 0.015, 0.743);
    w.add(bevel(0.167, 0.2, long ? 0.641 : 0.407, 0.036, navy), 0, 0.012, long ? 0.693 : 0.575);
    for (let i = 0; i < (long ? 5 : 3); i++)
      w.add(bevel(0.183, 0.209, 0.039, 0.013, tint), 0, 0.014, 0.486 + i * 0.093);
    w.add(
      tube(0.083, 0.095, 0.176, steel, 12).rotateX(Math.PI / 2),
      0,
      0.018,
      long ? 1.187 : 1.019,
    );
    w.add(tube(0.09, 0.09, 0.09, ink, 12).rotateX(Math.PI / 2), 0, 0.018, long ? 1.256 : 1.085);
    w.add(bevel(0.089, 0.119, 0.18, 0.023, navy), 0, 0.155, 0.156);
    w.add(tube(0.072, 0.072, long ? 0.397 : 0.197, ink).rotateX(Math.PI / 2), 0, 0.206, 0.181);
    w.add(oval(0.057, 0.058, 0.02, tint), 0, 0.208, long ? 0.38 : 0.282);
  }
  return w.build();
}
export const barrel = [1.13, 0.86, 1.3];

const skins = {
  walker: "#89cf69",
  runner: "#a7d65c",
  tank: "#62b6a0",
  spitter: "#bee739",
  boss: "#dc4a48",
};
const coats = {
  walker: "#7951a1",
  runner: "#ec3047",
  tank: "#ed9d22",
  spitter: "#4b7c77",
  boss: "#802851",
};
const heavy = (k: Kind) => k === "tank" || k === "boss";

export function skull(k: Kind) {
  const a = new Sculpt(),
    skin = skins[k],
    boss = k === "boss",
    acid = k === "spitter";
  const dark = boss ? "#791739" : "#396047";
  a.add(gradient(oval(0.461, 0.439, 0.403, skin, 16), dark, skin));
  a.add(oval(0.343, 0.184, 0.312, skin), 0, -0.215, 0.064);
  for (const s of sides) {
    a.add(oval(0.122, 0.119, 0.076, skin), s * 0.423, -0.047, 0.028);
    a.add(oval(0.059, 0.067, 0.046, dark), s * 0.459, -0.045, 0.072);
    // Hốc mắt lệch cỡ, con ngươi và chân mày.
    const r = s > 0 ? 0.143 : 0.166;
    a.add(oval(r + 0.038, r + 0.031, 0.071, "#2b2038").rotateY(s * 0.35), s * 0.187, 0.059, 0.331);
    a.add(
      oval(r * 0.79, r * 0.78, 0.051, acid ? "#f1ff62" : "#ff532b").rotateY(s * 0.35),
      s * 0.18,
      0.063,
      0.378,
    );
    a.add(oval(r * 0.48, r * 0.53, 0.033, "#fff296"), s * 0.17, 0.064, 0.413);
    a.add(oval(0.035, 0.045, 0.019, ink), s * 0.157, 0.059, 0.44);
    a.add(
      bevel(0.309, 0.092, 0.119, 0.04, dark)
        .rotateZ(s * (boss ? 0.49 : 0.32))
        .rotateY(s * 0.39),
      s * 0.191,
      0.188,
      0.322,
    );
  }
  a.add(oval(0.223, acid ? 0.174 : 0.124, 0.081, "#31152d").rotateZ(-0.116), 0, -0.184, 0.302);
  a.add(oval(0.135, 0.048, 0.033, "#e9506a"), 0, -0.235, 0.367);
  for (const s of sides) {
    a.add(
      cone(boss ? 0.071 : 0.054, boss ? 0.211 : 0.105, "#fff3bd", 8).rotateZ(Math.PI + s * 0.16),
      s * 0.148,
      -0.142,
      0.373,
    );
    a.add(bevel(0.065, 0.077, 0.034, 0.012, white).rotateZ(s * 0.19), s * 0.085, -0.251, 0.366);
  }
  if (k === "walker") {
    for (let i = -2; i <= 2; i++)
      a.add(
        oval(0.118, 0.158, 0.19, "#27404a").rotateZ(-0.58).rotateX(-0.43),
        i * 0.123,
        0.385 - 0.019 * i * i,
        -0.093,
      );
    a.add(
      bevel(0.2, 0.063, 0.036, 0.018, "#f8c87d").rotateZ(0.55).rotateY(-0.78),
      -0.321,
      0.223,
      0.203,
    );
  } else if (k === "runner") {
    for (let i = -2; i <= 2; i++)
      a.add(
        cone(0.139, 0.38 - 0.032 * i * i, "#ff422c", 8)
          .scale(0.78, 1, 1)
          .rotateX(-0.61),
        0,
        0.472 - 0.021 * i * i,
        i * 0.113,
      );
    for (const s of sides)
      a.add(
        bevel(0.113, 0.294, 0.164, 0.043, "#f72b46").rotateZ(s * 0.456),
        s * 0.368,
        0.143,
        -0.086,
      );
  } else if (acid) {
    for (const [x, y, z, r] of [
      [-0.19, 0.31, 0.01, 0.191],
      [0.093, 0.36, -0.097, 0.212],
      [0.275, 0.236, 0.1, 0.144],
      [-0.31, 0.153, -0.14, 0.134],
    ] as const) {
      a.add(oval(r, r, r, "#94e329"), x, y, z);
      a.add(oval(0.052, 0.043, 0.041, "#f2ff89"), x - 0.035, y + r * 0.66, z + r * 0.65);
    }
    for (const s of sides) a.add(oval(0.064, 0.114, 0.036, "#a1f937"), s * 0.128, -0.31, 0.348);
  } else if (boss) {
    for (const s of sides) {
      a.add(cone(0.159, 0.551, "#ffe9a2", 12).rotateZ(-s * 0.66), s * 0.43, 0.369, -0.047);
      a.add(oval(0.16, 0.13, 0.181, "#98384b"), s * 0.322, 0.248, -0.073);
    }
    a.add(cone(0.147, 0.31, "#ffc145"), 0, 0.421, -0.064);
  } else {
    a.add(oval(0.483, 0.232, 0.45, navy, 14), 0, 0.282, -0.013);
    a.add(oval(0.505, 0.062, 0.474, gold, 16), 0, 0.251, 0.014);
    a.add(bevel(0.164, 0.117, 0.565, 0.04, gold), 0, 0.479, -0.037);
  }
  return a.build();
}
export function monster(k: Kind) {
  const a = new Sculpt(),
    big = heavy(k),
    color = coats[k];
  a.add(oval(big ? 0.434 : 0.318, 0.415, big ? 0.337 : 0.266, color), 0, 0.761, -0.069);
  a.add(oval(0.31, 0.143, 0.241, ink), 0, 0.488, -0.024);
  a.add(oval(0.264, 0.154, 0.271, skins[k]), 0, 0.993, 0.049);
  for (const s of sides) {
    a.add(bevel(0.081, 0.399, 0.077, 0.025, ink).rotateZ(-s * 0.387), s * 0.125, 0.792, 0.144);
    if (big) {
      a.add(oval(0.24, 0.249, 0.317, navy), s * 0.427, 1.005, -0.081);
      a.add(oval(0.25, 0.139, 0.328, steel), s * 0.434, 1.107, -0.085);
      for (const j of [-1, 1])
        a.add(cone(0.098, 0.338, "#ffdb88").rotateZ(-s * 0.76), s * 0.556, 1.284, j * 0.153 - 0.09);
    }
  }
  if (k === "spitter")
    for (const s of sides) a.add(oval(0.24, 0.298, 0.226, "#95ec38"), s * 0.16, 0.998, -0.292);
  if (k === "runner") a.add(oval(0.268, 0.122, 0.218, "#fa2941"), 0, 1.044, 0.033);
  if (k === "boss")
    a.add(bevel(0.204, 0.204, 0.105, 0.023, "#ffb432").rotateZ(0.785), 0, 0.836, 0.261);
  return a.build();
}
export function claw(k: Kind) {
  const a = new Sculpt(),
    skin = skins[k],
    big = heavy(k),
    r = big ? 0.154 : 0.112;
  a.add(oval(r + 0.036, r + 0.041, 0.208, coats[k]), 0, 0, 0.086);
  a.add(oval(r, r, 0.252, skin), 0, -0.041, 0.32);
  if (big) a.add(tube(0.188, 0.153, 0.19, navy).rotateX(Math.PI / 2), 0, -0.041, 0.411);
  a.add(oval(r + 0.024, r + 0.016, r, skin), 0, -0.026, 0.554);
  for (let i = -1; i <= 1; i++)
    a.add(cone(0.047, 0.168, "#ffebbb", 6).rotateX(1.5), i * 0.085, -0.032, 0.684 - 0.027 * i * i);
  return a.build();
}
export function boot() {
  const a = new Sculpt();
  a.add(oval(0.122, 0.193, 0.127, navy), 0, -0.143, 0);
  a.add(bevel(0.228, 0.202, 0.241, 0.063, steel), 0, -0.237, 0.038);
  a.add(bevel(0.252, 0.218, 0.373, 0.079, ink), 0, -0.354, 0.062);
  a.add(bevel(0.26, 0.067, 0.382, 0.028, "#394763"), 0, -0.44, 0.064);
  return a.build();
}
