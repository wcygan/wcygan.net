import {
  AmbientLight,
  BackSide,
  BasicShadowMap,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  buildModel,
  MODEL_IDS,
  type Finish,
  type IdentityModelId,
} from "./models";
import { orientationAt } from "./motion";
import { softenShadows } from "./shadows";

/** World units from the center to the edge of each model's square view. */
const VIEW_HALF = 1.7;
const FIELD_OF_VIEW = 20;
const IDENTITY = new Quaternion();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

const FINISHES: Record<
  Finish,
  { roughness: number; clearcoat: number; environment: number }
> = {
  ink: { roughness: 0.34, clearcoat: 1, environment: 1 },
  blue: { roughness: 0.42, clearcoat: 0.8, environment: 0.75 },
  porcelain: { roughness: 0.45, clearcoat: 0.5, environment: 1.15 },
  enamel: { roughness: 0.3, clearcoat: 0.8, environment: 0.7 },
};

/** Softboxes around the models. Their reflections give the glossy ink shape. */
function buildStudio(renderer: WebGLRenderer) {
  const studio = new Scene();
  const panel = (
    color: string,
    power: number,
    width: number,
    height: number,
    position: [number, number, number],
  ) => {
    const mesh = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(power),
        side: DoubleSide,
      }),
    );
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  studio.add(
    new Mesh(
      new SphereGeometry(20, 16, 12),
      new MeshBasicMaterial({
        color: new Color("#f4f3f0").multiplyScalar(0.42),
        side: BackSide,
      }),
    ),
  );
  panel("#fffaf2", 2.6, 6, 4, [-5, 8, 5]);
  panel("#e6eeff", 1.4, 3, 9, [10, 1, 3]);
  panel("#eef2ff", 0.7, 7, 3, [1, 3, 11]);
  panel("#fff6ec", 1.3, 9, 2.5, [0, -9, 4]);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(studio, 0.02);
  generator.dispose();
  studio.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    (object.material as MeshBasicMaterial).dispose();
  });
  return target;
}

/**
 * The shadow each model casts on the page. The models receive none themselves:
 * with nothing sunk or raised, there is nothing on them to cast one.
 */
function createPageShadow() {
  const material = new ShadowMaterial({
    color: "#21201c",
    opacity: 0.16,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "void main() {",
      "varying vec2 vPage;\nvoid main() {\n  vPage = position.xy;",
    );
    softenShadows(shader, 51);
    // Fade out before the edge of the model's square view.
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying vec2 vPage;\nvoid main() {")
      .replace(
        "getShadowMask()",
        "mix(getShadowMask(), 1.0, smoothstep(1.15, 1.62, max(abs(vPage.x), abs(vPage.y))))",
      );
  };
  const page = new Mesh(new PlaneGeometry(8, 8), material);
  page.position.z = -0.22;
  page.renderOrder = -1;
  page.receiveShadow = true;
  return page;
}

/** Renderer, lights, and models shared by the live row and its still images. */
function createStage(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = BasicShadowMap;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const environment = buildStudio(renderer);
  scene.environment = environment.texture;
  scene.add(new AmbientLight("#ffffff", 0.25));

  const key = new DirectionalLight("#fff8ee", 2.1);
  key.position.set(-2.6, 4.2, 5.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.0004;
  const shadowCamera = key.shadow.camera;
  shadowCamera.left = shadowCamera.bottom = -2.1;
  shadowCamera.right = shadowCamera.top = 2.1;
  shadowCamera.near = 2;
  shadowCamera.far = 12;
  scene.add(key);

  scene.add(createPageShadow());

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 30);
  camera.position.z =
    VIEW_HALF / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);

  const models = Object.fromEntries(
    MODEL_IDS.map((id) => {
      const group = new Group();
      group.visible = false;
      for (const { color, finish, geometry } of buildModel(id)) {
        const { clearcoat, environment, roughness } = FINISHES[finish];
        const material = new MeshPhysicalMaterial({
          color,
          roughness,
          clearcoat,
          clearcoatRoughness: 0.12,
          envMapIntensity: environment,
        });
        const mesh = new Mesh(geometry, material);
        mesh.castShadow = true;
        group.add(mesh);
      }
      scene.add(group);
      return [id, group];
    }),
  ) as Record<IdentityModelId, Group>;

  return {
    renderer,
    scene,
    camera,
    models,
    /** Draws one model into a square, given from the canvas's top left. */
    draw(id: IdentityModelId, left: number, top: number, size: number) {
      const height = renderer.domElement.height / renderer.getPixelRatio();
      const bottom = height - top - size;
      renderer.setViewport(left, bottom, size, size);
      renderer.setScissor(left, bottom, size, size);
      renderer.setScissorTest(true);
      renderer.clearDepth();
      models[id].visible = true;
      renderer.render(scene, camera);
      models[id].visible = false;
    },
    clear() {
      renderer.setScissorTest(false);
      renderer.clear();
    },
    dispose() {
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        (object.material as MeshPhysicalMaterial).dispose();
      });
      key.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

type LiveModel = {
  id: IdentityModelId;
  link: HTMLElement;
  view: HTMLElement;
  box: { left: number; top: number; size: number };
  time: number;
  /** The reader's own turn, applied on top of the idle motion. */
  turn: Quaternion;
  spinX: number;
  spinY: number;
  emphasis: number;
  emphasized: boolean;
};

export type IdentityScene = {
  setActive(active: boolean): void;
  dispose(): void;
};

/** Pointer travel, in CSS pixels, that turns a press into a drag. */
const DRAG_THRESHOLD = 6;
/** Radians a model turns for a drag as long as its view, at any size. */
const TURN_PER_VIEW = 2.76;

const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 3);

/**
 * Draws the three models over their still images on one shared canvas. The DOM
 * owns layout: each model follows its `[data-identity-view]` element.
 */
export function createIdentityScene({
  host,
  onReady,
  onLost,
}: {
  host: HTMLElement;
  onReady: () => void;
  onLost: () => void;
}): IdentityScene {
  const canvas = document.createElement("canvas");
  canvas.className = "identity-card__scene";
  canvas.setAttribute("aria-hidden", "true");
  const stage = createStage(canvas);
  const { renderer } = stage;
  host.prepend(canvas);

  const live = [
    ...host.querySelectorAll<HTMLElement>("[data-identity-view]"),
  ].map(
    (view): LiveModel => ({
      id: view.dataset.identityView as IdentityModelId,
      link: view.closest("a")!,
      view,
      box: { left: 0, top: 0, size: 0 },
      time: 0,
      turn: new Quaternion(),
      spinX: 0,
      spinY: 0,
      emphasis: 0,
      emphasized: false,
    }),
  );

  const listeners = new AbortController();
  const { signal } = listeners;
  const step = new Quaternion();
  let drag: {
    model: LiveModel;
    pointer: number;
    x: number;
    y: number;
    at: number;
    moved: boolean;
  } | null = null;
  let active = false;
  let disposed = false;
  let compiled = false;
  let frame = 0;
  let last = 0;

  const rotate = (model: LiveModel, aboutX: number, aboutY: number) => {
    model.turn.premultiply(step.setFromAxisAngle(X, aboutX));
    model.turn.premultiply(step.setFromAxisAngle(Y, aboutY)).normalize();
  };

  const advance = (model: LiveModel, delta: number) => {
    const held = drag?.model === model && drag.moved;
    const target = model.emphasized || held ? 1 : 0;
    model.emphasis += (target - model.emphasis) * (1 - Math.exp(-delta * 12));
    if (held) return;
    model.time += delta;
    rotate(model, model.spinX * delta, model.spinY * delta);
    const friction = Math.exp(-delta * 2.6);
    model.spinX *= friction;
    model.spinY *= friction;
    // Ease back to the idle motion once a flick has mostly run out.
    const settling = 1 / (1 + Math.hypot(model.spinX, model.spinY) * 4);
    model.turn.slerp(IDENTITY, 1 - Math.exp(-delta * 1.1 * settling));
  };

  const draw = () => {
    stage.clear();
    for (const model of live) {
      const group = stage.models[model.id];
      orientationAt(model.id, model.time, group.quaternion).premultiply(
        model.turn,
      );
      group.scale.setScalar(1 + model.emphasis * 0.09);
      const { left, top, size } = model.box;
      if (size > 0) stage.draw(model.id, left, top, size);
    }
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    // Browser zoom and moving between displays change this without a resize.
    if (pixelRatio() !== renderer.getPixelRatio()) measure();
    for (const model of live) advance(model, delta);
    draw();
  };

  const updateLoop = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (active && compiled && !disposed) frame = requestAnimationFrame(tick);
  };

  const measure = () => {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(bounds.width, bounds.height, false);
    for (const model of live) {
      const view = model.view.getBoundingClientRect();
      model.box = {
        left: view.left - bounds.left,
        top: view.top - bounds.top,
        size: view.width,
      };
    }
    if (compiled) draw();
  };

  for (const model of live) {
    const { link } = model;
    const emphasize = () => {
      model.emphasized =
        link.matches(":focus-visible") ||
        (link.matches(":hover") && matchMedia("(hover: hover)").matches);
    };
    for (const type of ["pointerenter", "pointerleave", "focus", "blur"])
      link.addEventListener(type, emphasize, { signal });

    link.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag = {
          model,
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          at: event.timeStamp,
          moved: false,
        };
      },
      { signal },
    );
    link.addEventListener(
      "pointermove",
      (event) => {
        if (drag?.model !== model || drag.pointer !== event.pointerId) return;
        const x = event.clientX - drag.x;
        const y = event.clientY - drag.y;
        if (!drag.moved) {
          if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
          drag.moved = true;
          link.setPointerCapture(event.pointerId);
        }
        const seconds = Math.max((event.timeStamp - drag.at) / 1000, 0.004);
        const turn = TURN_PER_VIEW / model.box.size;
        const aboutX = y * turn;
        const aboutY = x * turn;
        rotate(model, aboutX, aboutY);
        const limit = (speed: number) => Math.max(-9, Math.min(9, speed));
        model.spinX = limit(aboutX / seconds);
        model.spinY = limit(aboutY / seconds);
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.at = event.timeStamp;
      },
      { signal },
    );
    const release = (event: PointerEvent) => {
      if (drag?.model !== model || drag.pointer !== event.pointerId) return;
      // A pause before letting go means place it, not flick it.
      if (event.timeStamp - drag.at > 80) model.spinX = model.spinY = 0;
      if (drag.moved && event.type === "pointerup") {
        // The browser sends the click right after; a turn must not follow the link.
        const swallow = (click: MouseEvent) => click.preventDefault();
        link.addEventListener("click", swallow, { once: true });
        setTimeout(() => link.removeEventListener("click", swallow), 0);
      }
      drag = null;
    };
    link.addEventListener("pointerup", release, { signal });
    link.addEventListener("pointercancel", release, { signal });
  }

  canvas.addEventListener(
    "webglcontextlost",
    () => {
      if (!disposed) onLost();
    },
    { signal },
  );

  const resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(canvas);
  for (const { view } of live) resizeObserver.observe(view);
  measure();

  for (const id of MODEL_IDS) stage.models[id].visible = true;
  const compiling = renderer.compileAsync(stage.scene, stage.camera);
  for (const id of MODEL_IDS) stage.models[id].visible = false;
  void compiling
    .then(() => {
      if (disposed) return;
      compiled = true;
      // Draw the still image's exact pose before that image is hidden.
      draw();
      onReady();
      updateLoop();
    })
    .catch(() => {
      if (!disposed) onLost();
    });

  return {
    setActive(next) {
      if (active === next) return;
      active = next;
      updateLoop();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      listeners.abort();
      resizeObserver.disconnect();
      canvas.remove();
      stage.dispose();
    },
  };
}

/** Renders a model's opening pose for `scripts/render-identity-posters.ts`. */
export function renderStill(id: IdentityModelId, size: number, seconds = 0) {
  const stage = createStage(document.createElement("canvas"));
  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(size, size, false);
  stage.clear();
  orientationAt(id, seconds, stage.models[id].quaternion);
  stage.draw(id, 0, 0, size);
  const image = stage.renderer.domElement.toDataURL("image/png");
  stage.dispose();
  return image;
}
