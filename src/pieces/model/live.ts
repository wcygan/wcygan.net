import { assemble, type Bench } from "./bench";
import type { Machine } from "./machine";
import type { Vector } from "./path";
import type { Rig } from "./rig";
import { createStage } from "./stage";
import { unpack } from "./unpack";
import type { ModelView } from "./view";

/** What a reader can see of a machine. */
export type NowOf<M> = M extends Machine<infer Now> ? Now : never;

/** How a machine looks, and what a reader can do with it. */
export interface ModelScene<M> {
  /** What the model is and does, for readers who cannot see it. */
  label: string;
  /** What it shows now, in a sentence under the picture. */
  says: (now: NowOf<M>) => string;
  /** Its width and height. The picture keeps this shape. */
  size: readonly [number, number];
  view: ModelView;
  /** Names of parts, right above a point of the model. */
  names: readonly { text: string; at: Vector }[];
  /** Makes its parts. */
  build?: (bench: Bench) => void;
  /** A file with parts, from `scripts/models/pack.ts`, for one designed elsewhere. */
  url?: string;
  /** Parts to press, by the joint they move on. */
  press: Readonly<Record<string, (machine: M) => void>>;
  /**
   * Parts to pull along the axis of their joint. It gets how many millimeters the
   * reader has moved it since they took it, and nothing when they let go.
   */
  pull?: Readonly<Record<string, (machine: M, moved?: number) => void>>;
  /** Parts to turn around the axis of their joint. It gets degrees instead. */
  twist?: Readonly<Record<string, (machine: M, turned?: number) => void>>;
  /** Returns what puts every part in its place, before each picture. */
  set(rig: Rig, machine: M): () => void;
}

/** The parts of a model, from its post and from its file. */
export async function shapesOf({
  build,
  url,
}: Pick<ModelScene<never>, "build" | "url">) {
  const file = url ? await unpack(url) : { joints: {}, parts: [] };
  const made = assemble(build ?? (() => {}));
  return {
    joints: { ...file.joints, ...made.joints },
    parts: [...file.parts, ...made.parts],
    prints: made.prints,
  };
}

export interface LiveModel {
  /** Whether the reader can see it. It rests while they can't. */
  show(visible: boolean): void;
  /** Whether the reader asked for less movement. Then changes are there at once. */
  calm(on: boolean): void;
  dispose(): void;
}

/** How far a finger moves, in pixels, before it no longer presses. */
const SLACK = 6;
/** How far the reader can look around, in degrees. */
const FAR = { side: 50, up: 35 } as const;
/** Milliseconds from one picture to the next: as it should be, and too slow. */
const PACE = { good: 1000 / 60, slow: 25 } as const;

export async function open<M extends Machine<unknown>>({
  canvas,
  scene,
  machine,
  onReady,
  onTurn,
  onLost,
}: {
  canvas: HTMLCanvasElement;
  scene: ModelScene<M>;
  machine: M;
  onReady: () => void;
  /** Whether the reader has turned the model away from its own view. */
  onTurn: (turned: boolean) => void;
  onLost: () => void;
}): Promise<LiveModel> {
  const stage = createStage(canvas, await shapesOf(scene), scene.view);
  const place = scene.set(stage.rig, machine);
  const parts = Object.keys({ ...scene.press, ...scene.pull, ...scene.twist });
  const listeners = new AbortController();
  const { signal } = listeners;

  let ready = false;
  let visible = false;
  let calm = false;
  let frame = 0;
  let last = 0;
  let turned = false;
  let pace: number = PACE.good;
  /** How sharp it is now, and while it moves. A slow phone needs less then. */
  const sharp = { now: 1, moving: 1 };
  const look = { side: 0, up: 0 };
  let hold: {
    pointer: number;
    does: "press" | "pull" | "twist" | "look";
    part?: string;
    x: number;
    y: number;
    /** Where on its joint the part was grabbed, or where it was last. */
    from: number;
    /** How far it has turned since. */
    turned: number;
  } | null = null;

  const draw = () => {
    place();
    stage.look(look.side, look.up);
    stage.draw();
    const away = Math.hypot(look.side, look.up) > 4;
    if (away !== turned) onTurn((turned = away));
  };
  let fits = "";
  const fit = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 3) * sharp.now;
    const next = `${width} by ${height} at ${density}`;
    if (!width || !height || next === fits) return;
    fits = next;
    stage.resize(width, height, density);
    if (ready) draw();
  };
  const tick = (now: number) => {
    // The first moment after a rest takes no time.
    const passed = last ? Math.min(now - last, 50) : 0;
    last = now;
    const moving = passed ? machine.step(passed / 1000) : true;
    if (hold?.does !== "look") {
      // Let go, and the model turns back to where it reads best.
      const rest = Math.exp(-0.005 * passed);
      look.side *= rest;
      look.up *= rest;
      if (Math.hypot(look.side, look.up) < 0.02) look.side = look.up = 0;
    }
    if (passed) pace += (passed - pace) / 10;
    if (pace > PACE.slow) {
      sharp.moving = Math.max(0.5, sharp.moving * 0.75);
      pace = PACE.good;
    }
    const again = moving || hold || look.side || look.up;
    const next = again ? sharp.moving : 1;
    if (next === sharp.now) draw();
    else {
      sharp.now = next;
      fit();
    }
    frame = again ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  };
  const wake = () => {
    if (!ready || !visible || frame) return;
    if (!calm) {
      frame = requestAnimationFrame(tick);
      return;
    }
    if (hold?.does !== "look") look.side = look.up = 0;
    machine.settle();
    draw();
  };
  machine.onWake(wake);

  const watcher = new ResizeObserver(fit);
  watcher.observe(canvas);
  // The model keeps its size when a reader zooms, but it needs more pixels.
  window.addEventListener("resize", fit, { signal });

  /** The part under a pointer. A finger is wide, so it may be a bit beside it. */
  const partAt = (event: PointerEvent) => {
    const reaches = event.pointerType === "mouse" ? [0] : [0, 10, 20];
    for (const reach of reaches)
      for (let i = 0; i < (reach ? 8 : 1); i += 1) {
        const angle = (i / 8) * 2 * Math.PI;
        const part = stage.find(
          event.clientX + Math.cos(angle) * reach,
          event.clientY + Math.sin(angle) * reach,
          parts,
        );
        if (part) return part;
      }
    return undefined;
  };
  const on = (
    type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
    listener: (event: PointerEvent) => void,
  ) => canvas.addEventListener(type, listener, { signal });

  on("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const { pointerId: pointer, clientX: x, clientY: y } = event;
    const part = partAt(event);
    hold = { pointer, does: "press", part, x, y, from: 0, turned: 0 };
  });
  on("pointermove", (event) => {
    if (hold?.pointer !== event.pointerId) {
      if (event.pointerType === "mouse")
        canvas.style.cursor = partAt(event) ? "pointer" : "";
      return;
    }
    const [x, y] = [event.clientX - hold.x, event.clientY - hold.y];
    if (hold.does === "press") {
      if (Math.hypot(x, y) < SLACK) return;
      const part = hold.part ?? "";
      hold.does = scene.pull?.[part]
        ? "pull"
        : scene.twist?.[part]
          ? "twist"
          : "look";
      if (hold.does === "pull") hold.from = stage.along(part, hold.x, hold.y);
      if (hold.does === "twist") hold.from = stage.around(part, hold.x, hold.y);
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
    }
    if (hold.does === "pull") {
      const moved =
        stage.along(hold.part!, event.clientX, event.clientY) - hold.from;
      scene.pull![hold.part!]!(machine, moved);
      return;
    }
    if (hold.does === "twist") {
      const next = stage.around(hold.part!, event.clientX, event.clientY);
      // The short way around, so that it can go around more than once.
      hold.turned += ((((next - hold.from + 180) % 360) + 360) % 360) - 180;
      hold.from = next;
      scene.twist![hold.part!]!(machine, hold.turned);
      return;
    }
    // Across the whole picture is about a third of the way around the model.
    const turn = 110 / canvas.getBoundingClientRect().width;
    const within = (value: number, most: number) =>
      Math.max(-most, Math.min(most, value));
    look.side = within(look.side - x * turn, FAR.side);
    look.up = within(look.up + y * turn, FAR.up);
    hold.x = event.clientX;
    hold.y = event.clientY;
    if (calm) draw();
    else wake();
  });
  const release = (event: PointerEvent) => {
    if (hold?.pointer !== event.pointerId) return;
    const { does, part } = hold;
    hold = null;
    canvas.style.cursor = "";
    if (part && does === "pull") scene.pull![part]!(machine);
    else if (part && does === "twist") scene.twist![part]!(machine);
    else if (part && does === "press" && event.type === "pointerup")
      scene.press[part]?.(machine);
    wake();
  };
  on("pointerup", release);
  on("pointercancel", release);
  canvas.addEventListener("webglcontextlost", onLost, { signal });

  fit();
  await stage.prepare();
  ready = true;
  // The same moment as the still picture, before that picture goes.
  draw();
  onReady();

  return {
    show(next) {
      visible = next;
      if (visible) return wake();
      cancelAnimationFrame(frame);
      frame = last = 0;
    },
    calm(next) {
      calm = next;
    },
    dispose() {
      cancelAnimationFrame(frame);
      listeners.abort();
      watcher.disconnect();
      machine.onWake(() => {});
      stage.dispose();
    },
  };
}
