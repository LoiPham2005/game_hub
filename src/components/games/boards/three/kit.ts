import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  PCFShadowMap,
  SRGBColorSpace,
  WebGLRenderer,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
  type Texture,
} from "three";

type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

export function canvasTexture(width: number, height: number, paint: Paint): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

/** Đốm sáng tròn mờ dần, dùng cho đèn và bóng dưới gầm xe. */
export function softDot(): Texture {
  return canvasTexture(64, 64, (ctx) => {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#ffffffff");
    glow.addColorStop(0.35, "#ffffff99");
    glow.addColorStop(1, "#ffffff00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Giải phóng bộ nhớ card đồ hoạ của cả một nhánh cảnh. */
export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<Mesh>;
    geometry?.dispose();
    for (const each of [material ?? []].flat()) {
      (each as MeshBasicMaterial).map?.dispose();
      each.dispose();
    }
  });
}

export function createRenderer(): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}
