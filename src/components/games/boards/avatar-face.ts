const FACE_SIZE = 128;

/** Chuyển hình đại diện SVG thành ảnh tròn để vẽ lên canvas. */
export async function drawFace(svg: SVGSVGElement): Promise<HTMLCanvasElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(FACE_SIZE));
  copy.setAttribute("height", String(FACE_SIZE));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const face = document.createElement("canvas");
  face.width = face.height = FACE_SIZE;
  const ctx = face.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(FACE_SIZE / 2, FACE_SIZE / 2, FACE_SIZE / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = svg.style.backgroundColor;
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.drawImage(image, 0, 0, FACE_SIZE, FACE_SIZE);
  return face;
}
