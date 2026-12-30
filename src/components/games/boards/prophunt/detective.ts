import { bevel, gradient, oval, rim, Sculpt } from "../three/sculpt";
import { cone, tube } from "../three/shapes";

const rust = "#c73c1c",
  fur = "#ff7023",
  chocolate = "#462137",
  black = "#170f25",
  cream = "#fff0c6",
  gold = "#ffb01c";
const sides = [-1, 1];
export const scarves = ["#00bec3", "#fc4674", "#8954ff", "#87cd19"];

// Gương mặt hướng chếch lên máy quay để thấy cả hai mắt từ trên cao.
export function panda(index: number) {
  const a = new Sculpt();
  for (const s of sides) {
    a.add(oval(0.166, 0.201, 0.091, chocolate).rotateZ(s * -0.6), s * 0.294, 0.247, -0.075);
    a.add(oval(0.14, 0.176, 0.07, cream).rotateZ(s * -0.6), s * 0.296, 0.254, -0.034);
    a.add(oval(0.106, 0.13, 0.052, "#99342a").rotateZ(s * -0.6), s * 0.304, 0.259, -0.005);
  }
  a.add(gradient(oval(0.436, 0.354, 0.324, fur, 18), rust, fur));
  for (const s of sides) {
    // Chỏm má và viền trắng quanh mặt.
    a.add(oval(0.202, 0.16, 0.162, cream, 12).rotateZ(s * 0.25), s * 0.223, -0.103, 0.106);
    a.add(cone(0.11, 0.178, cream).rotateZ(-s * 1.32), s * 0.378, -0.101, 0.055);
    a.add(
      oval(0.127, 0.178, 0.077, "#702434", 12)
        .rotateZ(s * 0.33)
        .rotateY(s * 0.4),
      s * 0.186,
      -0.056,
      0.238,
    );
    a.add(
      oval(0.1, 0.056, 0.039, cream)
        .rotateZ(s * 0.29)
        .rotateY(s * 0.45),
      s * 0.191,
      0.134,
      0.244,
    );
    a.add(oval(0.075, 0.09, 0.039, black, 14).rotateY(s * 0.34), s * 0.163, -0.021, 0.307);
    a.add(oval(0.03, 0.033, 0.023, "#ffffff"), s * 0.162 - 0.016, 0.003, 0.343);
    a.add(oval(0.051, 0.027, 0.023, "#ff8462").rotateY(s * 0.39), s * 0.251, -0.112, 0.277);
  }
  a.add(oval(0.165, 0.112, 0.074, cream, 14), 0, -0.137, 0.281);
  a.add(oval(0.05, 0.041, 0.014, chocolate), 0, -0.17, 0.352);
  a.add(oval(0.031, 0.017, 0.009, "#ff747e"), 0, -0.19, 0.361);
  a.add(oval(0.071, 0.046, 0.039, black), 0, -0.099, 0.358);
  a.add(oval(0.023, 0.01, 0.009, cream), -0.015, -0.087, 0.392);
  for (const i of [-1, 0, 1])
    a.add(
      oval(0.063, 0.112, 0.079, fur).rotateZ(-0.56),
      i * 0.061,
      0.315 - 0.027 * Math.abs(i),
      0.079,
    );
  const color = scarves[index]!;
  if (index === 0) {
    // Mũ thám tử hai vành, viền vàng và cúc đỉnh.
    a.add(oval(0.239, 0.147, 0.193, "#096671", 14), 0, 0.343, 0.039);
    a.add(oval(0.252, 0.045, 0.193, color, 14), 0, 0.291, 0.141);
    a.add(oval(0.055, 0.045, 0.056, gold), 0, 0.491, 0.061);
    a.add(oval(0.05, 0.047, 0.022, gold), 0, 0.371, 0.229);
  } else if (index === 1) {
    for (const s of sides)
      a.add(
        oval(0.112, 0.086, 0.065, color).rotateZ(s * 0.45),
        -0.178 + s * 0.091,
        0.287 + s * 0.03,
        0.2,
      );
    a.add(oval(0.07, 0.068, 0.064, gold), -0.178, 0.287, 0.246);
  } else if (index === 2) {
    a.add(oval(0.274, 0.131, 0.195, color, 14).rotateZ(0.22), 0.033, 0.371, 0.08);
    a.add(oval(0.194, 0.049, 0.139, "#512878").rotateZ(0.22), 0.026, 0.289, 0.128);
    a.add(oval(0.041, 0.049, 0.039, gold), 0.094, 0.492, 0.096);
  } else {
    a.add(tube(0.022, 0.025, 0.171, "#347546").rotateZ(-0.1), 0, 0.424, 0.108);
    for (const s of sides)
      a.add(oval(0.138, 0.066, 0.054, color).rotateZ(s * 0.43), s * 0.105, 0.528, 0.122);
  }
  return a.build();
}
export function coat(scarf: string) {
  const a = new Sculpt();
  a.add(oval(0.245, 0.264, 0.201, "#167485"), 0, 0.319, 0);
  a.add(oval(0.171, 0.199, 0.1, "#ffc455"), 0, 0.304, 0.119);
  a.add(bevel(0.357, 0.298, 0.173, 0.054, "#703335"), 0, 0.343, -0.187);
  a.add(bevel(0.286, 0.141, 0.094, 0.043, "#cb6928"), 0, 0.382, -0.251);
  a.add(oval(0.297, 0.088, 0.247, scarf), 0, 0.502, 0);
  a.add(bevel(0.124, 0.339, 0.076, 0.036, scarf).rotateZ(0.81).rotateX(0.37), 0.238, 0.389, -0.053);
  a.add(oval(0.063, 0.065, 0.034, gold), 0, 0.473, 0.225);
  for (const s of sides) {
    a.add(oval(0.087, 0.136, 0.091, "#ffb035").rotateZ(s * 0.47), s * 0.221, 0.364, 0.055);
    a.add(oval(0.085, 0.093, 0.084, chocolate), s * 0.273, 0.295, 0.147);
  }
  return a.build();
}
export function lens() {
  const a = new Sculpt();
  a.add(tube(0.033, 0.033, 0.19, chocolate).rotateZ(-0.423), -0.092, -0.205, 0);
  a.add(rim(0.137, 0.032, chocolate));
  a.add(rim(0.137, 0.019, gold), 0, 0, 0.021);
  a.add(gradient(oval(0.123, 0.123, 0.021, "#66effe", 16), "#26aec8", "#c9ffff"), 0, 0, 0.012);
  a.add(oval(0.023, 0.052, 0.01, "#f7ffff").rotateZ(-0.56), -0.054, 0.036, 0.033);
  return a.build();
}
export function tail() {
  const t = new Sculpt();
  for (let i = 0; i < 6; i++) {
    const r = 0.114 + Math.sin(i * 0.64) * 0.031;
    t.add(
      oval(r, r, 0.127, i % 2 ? rust : "#ff9c44").rotateY(0.59),
      -i * 0.068,
      0.044 * i,
      -i * 0.103,
    );
  }
  return t.build();
}
export function paw() {
  const a = new Sculpt();
  a.add(oval(0.092, 0.106, 0.123, chocolate), 0, 0, 0.014);
  a.add(oval(0.091, 0.043, 0.124, "#301a33"), 0, -0.064, 0.022);
  return a.build();
}
// Biểu cảm chỉ được gắn vào ô đồng đội mà máy chủ cho phép nhìn thấy.
export function expression(blink: boolean) {
  const a = new Sculpt();
  for (const side of sides) {
    if (blink) {
      a.add(bevel(0.107, 0.038, 0.029, 0.014, black).rotateZ(side * 0.15), side * 0.137, 0.012, 0);
    } else {
      a.add(oval(0.078, 0.102, 0.038, "#fffbee"), side * 0.137, 0.012, 0);
      a.add(oval(0.059, 0.086, 0.038, black), side * 0.133, 0.011, 0.022);
      a.add(oval(0.022, 0.026, 0.018, "#fff"), side * 0.133 - 0.015, 0.042, 0.056);
    }
    a.add(oval(0.045, 0.023, 0.019, "#ff6382"), side * 0.195, -0.075, 0);
  }
  a.add(oval(0.052, 0.042, 0.023, black), 0, -0.061, 0);
  a.add(oval(0.031, 0.016, 0.01, "#ff7990"), 0, -0.077, 0.022);
  return a.build();
}
