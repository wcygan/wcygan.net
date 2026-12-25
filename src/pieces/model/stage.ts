import {
  AmbientLight,
  BackSide,
  BasicShadowMap,
  type BufferGeometry,
  Color,
  DirectionalLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  type Object3D,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { materials, missing } from "../tokens";
import { printAll } from "./letters";
import { boundsOf, createRig } from "./rig";
import { fadeAtEdge, seeThrough, soften } from "./shadows";
import type { ModelPaint, ModelShapes } from "./unpack";
import { DEGREE, eye, LENS, type ModelView } from "./view";

/** What each paint is made of. The colors are those of the flat pictures. */
const FINISH: Readonly<Record<ModelPaint, MeshPhysicalMaterialParameters>> = {
  board: { color: materials.board.face, roughness: 0.62 },
  record: { color: materials.record.face, roughness: 0.55 },
  machine: { color: materials.machine.edge, roughness: 0.42, clearcoat: 0.3 },
  follow: { color: materials.follow.face, roughness: 0.42, clearcoat: 0.5 },
  second: { color: materials.second.face, roughness: 0.42, clearcoat: 0.5 },
  well: { color: missing.face, roughness: 0.75 },
  glass: {
    color: "#ffffff",
    roughness: 0.08,
    transparent: true,
    depthWrite: false,
  },
  pin: { color: materials.record.rim, roughness: 0.35 },
  print: { color: materials.record.print, roughness: 1 },
};

/** Large soft lamps around the model, which its rounded edges catch. */
function studio(renderer: WebGLRenderer) {
  const room = new Scene();
  const add = (geometry: BufferGeometry, color: string, power: number) => {
    const lamp = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(power),
        side: BackSide,
      }),
    );
    room.add(lamp);
    return lamp;
  };
  add(new SphereGeometry(20, 16, 12), "#f6f5f2", 0.62);
  const panel = (
    color: string,
    power: number,
    [width, height]: [number, number],
    at: [number, number, number],
  ) => {
    const lamp = add(new PlaneGeometry(width, height), color, power);
    lamp.position.set(...at);
    lamp.lookAt(0, 0, 0);
    lamp.rotateY(Math.PI);
  };
  panel("#fffaf2", 2.1, [8, 6], [-5, 9, 5]);
  panel("#ffffff", 2.6, [11, 6], [-2, 2.5, 10]);
  panel("#eef3ff", 0.9, [3, 9], [10, 2, 2]);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
  generator.dispose();
  room.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    (object.material as Material).dispose();
  });
  return target;
}

export type Stage = ReturnType<typeof createStage>;

/** The model on the page: its light, its shadow, and the reader's place. */
export function createStage(
  canvas: HTMLCanvasElement,
  shapes: ModelShapes,
  view: ModelView,
) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = BasicShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const environment = studio(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  scene.add(new AmbientLight("#ffffff", 0.3));

  const at = new Vector3(...view.at);
  const reach = view.across * 0.75;
  const [near, far] = [200, 1100];
  /** A lamp, and how wide it is: the tangent of the angle it is seen under. */
  const lamp = (
    color: string,
    power: number,
    from: [number, number, number],
    wide: number,
  ) => {
    const light = new DirectionalLight(color, power);
    light.position
      .set(...from)
      .setLength(600)
      .add(at);
    light.target.position.copy(at);
    light.castShadow = true;
    light.shadow.mapSize.setScalar(2048);
    light.shadow.normalBias = 1.2;
    light.shadow.bias = -0.0006;
    light.shadow.radius = (wide * (far - near)) / (2 * reach);
    const sees = light.shadow.camera;
    sees.left = sees.bottom = -reach;
    sees.right = sees.top = reach;
    [sees.near, sees.far] = [near, far];
    scene.add(light, light.target);
    return light;
  };
  const lamps = [
    // Over the reader's left shoulder, and straight above.
    lamp("#fffaf3", 1.65, [-0.5, 1.15, 0.72], 0.12),
    lamp("#ffffff", 0.3, [0.05, 1, 0.12], 0.3),
  ];

  const finishes = new Map<ModelPaint, MeshPhysicalMaterial>();
  const finish = (paint: ModelPaint) => {
    let material = finishes.get(paint);
    if (!material) {
      material = new MeshPhysicalMaterial({
        ...FINISH[paint],
        clearcoatRoughness: 0.25,
      });
      material.onBeforeCompile = (shader) => {
        soften(shader, { widest: 0.008, probes: 8, samples: 20 });
        if (paint === "glass") seeThrough(shader);
      };
      finishes.set(paint, material);
    }
    return material;
  };

  const { rig, model, find } = createRig(shapes, finish);
  scene.add(model);
  /** Ink and paint for letters, which let through what they are printed on. */
  const ink = (paint: ModelPaint, alphaMap: Texture) => {
    const material = new MeshPhysicalMaterial({
      ...FINISH[paint],
      alphaMap,
      transparent: true,
      depthWrite: false,
    });
    material.onBeforeCompile = finish(paint).onBeforeCompile;
    return material;
  };
  let letters: Texture | undefined;

  const ground = new ShadowMaterial({
    color: "#21201c",
    opacity: 0.17,
    depthWrite: false,
  });
  /** Its width and height, and how many of its pixels make one on the page. */
  const size = { value: new Vector3() };
  ground.onBeforeCompile = (shader) => {
    soften(shader, { widest: 0.05, probes: 16, samples: 48 });
    fadeAtEdge(shader, size);
  };
  const page = new Mesh(new PlaneGeometry(1200, 1200), ground);
  page.rotation.x = -Math.PI / 2;
  page.position.y = -0.2;
  page.renderOrder = -1;
  page.receiveShadow = true;
  scene.add(page);

  const camera = new PerspectiveCamera(LENS, 1, 200, 8000);
  /** Degrees that the reader has turned away from the view. */
  let [side, up] = [0, 0];
  const aim = () => {
    const from = {
      ...view,
      turn: view.turn + side,
      lean: Math.min(75, Math.max(2, view.lean + up)),
    };
    camera.position.set(...eye(from, camera.aspect));
    camera.lookAt(at);
    camera.updateMatrixWorld();
  };

  const ray = new Raycaster();
  const pointer = new Vector2();
  /** Points a ray from the reader through a place on the canvas. */
  const point = (x: number, y: number) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((x - box.left) / box.width) * 2 - 1,
      1 - ((y - box.top) / box.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    return ray;
  };

  return {
    /** What a post moves its parts with. */
    rig,
    /** Which of these joints is under a place on the page. */
    find(x: number, y: number, names: readonly string[]) {
      const [hit] = point(x, y).intersectObjects(
        names.map((name) => find(name).group),
      );
      // It may be on something else that the joint carries.
      for (
        let part: Object3D | null = hit?.object ?? null;
        part;
        part = part.parent
      )
        if (names.includes(part.name)) return part.name;
      return undefined;
    },
    /** The place on a joint's axis that is under a place on the page, in millimeters. */
    along(name: string, x: number, y: number) {
      const { axis, home } = find(name);
      const { origin, direction } = point(x, y).ray;
      const between = home.clone().sub(origin);
      const facing = axis.dot(direction);
      return (
        (facing * direction.dot(between) - axis.dot(between)) /
        (1 - facing * facing)
      );
    },
    /**
     * How far around a joint a place on the page is, in degrees. Something that
     * is seen from its side turns as if the reader rolled it.
     */
    around(name: string, x: number, y: number) {
      const { axis, home } = find(name);
      const { origin, direction } = point(x, y).ray;
      const between = home.clone().sub(origin);
      const facing = axis.dot(direction);
      if (Math.abs(facing) > 0.25) {
        const hit = direction
          .clone()
          .multiplyScalar(axis.dot(between) / facing);
        const out = hit.add(origin).sub(home);
        const zero = new Vector3(0, 1, 0).projectOnPlane(axis);
        if (zero.length() < 0.1) zero.set(0, 0, -1).projectOnPlane(axis);
        zero.normalize();
        const side = axis.clone().cross(zero);
        return Math.atan2(out.dot(side), out.dot(zero)) / DEGREE;
      }
      // Its front moves along this line. 1 mm there is 2 degrees.
      const line = axis.clone().cross(direction).negate().normalize();
      const near = line.dot(direction);
      return (
        (2 * (near * direction.dot(between) - line.dot(between))) /
        (1 - near * near)
      );
    },
    /** Looks at the model from further to the side or above, in degrees. */
    look(nextSide: number, nextUp: number) {
      [side, up] = [nextSide, nextUp];
      aim();
    },
    resize(width: number, height: number, density: number) {
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
      size.value.set(canvas.width, canvas.height, density);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      aim();
    },
    async prepare() {
      letters = await printAll(shapes.prints ?? [], ink, (mesh, joint) => {
        (joint ? find(joint).group : model).add(mesh);
      });
      await renderer.compileAsync(scene, camera);
    },
    /** What it costs to draw. */
    cost: () => ({ ...renderer.info.render }),
    /** Where a joint is now, or nothing when it isn't shown. */
    where(name?: string) {
      const group = name ? find(name).group : model;
      model.updateMatrixWorld(true);
      for (let part: Object3D | null = group; part; part = part.parent)
        if (!part.visible) return undefined;
      return group.matrixWorld;
    },
    /** Which part of the picture it fills, and its lowest point on the desk. */
    bounds: (aspect: number) => boundsOf(model, view, aspect),
    draw: () => renderer.render(scene, camera),
    dispose() {
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        (object.material as Material).dispose();
      });
      letters?.dispose();
      for (const light of lamps) light.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
