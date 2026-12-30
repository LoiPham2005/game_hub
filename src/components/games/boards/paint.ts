export function ink(c: CanvasRenderingContext2D) {
  function oval(x: number, y: number, a: number, b: number, color: string, angle = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, 2 * Math.PI);
    c.fill();
  }
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function path(d: string, color: string | CanvasGradient, stroke = "", width = 1) {
    const p = new Path2D(d);
    if (color) {
      c.fillStyle = color;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  function fade(y: number, h: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = "#fff",
    align: CanvasTextAlign = "center",
  ) {
    c.fillStyle = color;
    c.font = "800 " + size + "px system-ui, sans-serif";
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(s, x, y);
  }
  return { oval, rect, path, fade, text };
}
