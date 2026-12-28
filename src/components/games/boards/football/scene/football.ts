import {
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";

/** Vẽ to hơn thật một chút cho dễ theo dõi. */
const RADIUS = 0.29;

/** Quả bóng da: đa giác đen trắng, lăn đúng hướng chạy, có bóng đổ để biết đang bay cao tới đâu. */
export class FootballModel {
  readonly group = new Group();
  private readonly skin: Mesh<IcosahedronGeometry, MeshLambertMaterial>;
  private readonly shade: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly spin = new Quaternion();
  private readonly axis = new Vector3();

  constructor() {
    const geometry = new IcosahedronGeometry(RADIUS, 5);
    const position = geometry.getAttribute("position");
    const corners = new IcosahedronGeometry(1, 0).getAttribute("position");
    const colors: number[] = [];
    const [spot, corner] = [new Vector3(), new Vector3()];
    const [dark, light] = [new Color("#1b1d26"), new Color("#ffffff")];
    for (let i = 0; i < position.count; i += 3) {
      spot.set(0, 0, 0);
      for (let k = 0; k < 3; k++) spot.add(corner.fromBufferAttribute(position, i + k));
      spot.normalize();
      let near = -1;
      for (let c = 0; c < corners.count; c++)
        near = Math.max(near, corner.fromBufferAttribute(corners, c).normalize().dot(spot));
      const { r, g, b } = near > 0.935 ? dark : light;
      for (let k = 0; k < 3; k++) colors.push(r, g, b);
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    this.skin = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
    this.skin.castShadow = true;
    this.shade = new Mesh(
      new CircleGeometry(RADIUS * 1.15, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: "#04140a",
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.shade.position.y = 0.035;
    this.group.add(this.skin, this.shade);
  }

  update(x: number, y: number, z: number, isFire: boolean): void {
    const [dx, dz] = [x - this.group.position.x, z - this.group.position.z];
    const moved = Math.hypot(dx, dz);
    if (moved > 0.0005 && moved < 3) {
      this.axis.set(dz / moved, 0, -dx / moved);
      this.skin.quaternion.premultiply(this.spin.setFromAxisAngle(this.axis, moved / RADIUS));
    }
    this.group.position.set(x, 0, z);
    this.skin.position.y = y + RADIUS;
    this.skin.material.emissive.set(isFire ? "#ff5a12" : "#3a3a3a");
    this.skin.material.emissiveIntensity = isFire ? 1.2 : 0.7;
    const high = Math.min(1, y / 5);
    this.shade.scale.setScalar(1 + high * 0.9);
    this.shade.material.opacity = 0.42 * (1 - high * 0.65);
  }
}
