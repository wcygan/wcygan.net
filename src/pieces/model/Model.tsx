import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { LiveModel, ModelScene, NowOf } from "./live";
import type { Machine } from "./machine";
import { project } from "./view";

export interface ModelProps<M extends Machine<unknown>> {
  /** What the model does. */
  machine: M;
  /** How it looks, and what a reader can do with it. */
  scene: ModelScene<M>;
  /** A picture of it as the page opens, from `scripts/models/still.ts`. */
  still: string;
  /** Controls that do the same as the parts of the model. */
  children: (now: NowOf<M>) => ReactNode;
}

const saving = () =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * A model that works, in 3D. The page arrives with a picture of it, and the 3D
 * code loads when the reader comes near. Where it can't run, the picture stays.
 */
export function Model<M extends Machine<unknown>>({
  machine,
  scene,
  still,
  children,
}: ModelProps<M>) {
  const [width, height] = scene.size;
  const figure = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"still" | "live" | "never">("still");
  /** A phone can take the graphics away from a page that is in the background. */
  const [losses, setLosses] = useState(0);
  const now = useSyncExternalStore(
    machine.subscribe,
    machine.now,
    machine.now,
  ) as NowOf<M>;

  useEffect(() => {
    const element = canvas.current;
    if (!element || !figure.current) return;
    if (saving() || !("IntersectionObserver" in window) || losses > 3)
      return setState("never");
    const less = window.matchMedia("(prefers-reduced-motion: reduce)");
    let live: LiveModel | undefined;
    let left = false;
    /** How much of the figure is on the screen. */
    let seen = 0;

    const update = () => {
      live?.calm(less.matches);
      live?.show(seen > 0 && !document.hidden);
      if (live && seen > 0.5 && !less.matches) machine.arrive();
    };
    const load = async () => {
      try {
        const { open } = await import("./live");
        if (left) return;
        const opened = await open({
          canvas: element,
          scene,
          machine,
          onReady: () => setState("live"),
          onTurn: (turned) =>
            figure.current?.toggleAttribute("data-turned", turned),
          onLost: () => {
            setState("still");
            setLosses((count) => count + 1);
          },
        });
        if (left) return opened.dispose();
        live = opened;
        update();
      } catch (error) {
        console.warn("This model stays a picture.", error);
        if (!left) setState("never");
      }
    };

    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        void load();
      },
      { rootMargin: "600px 0px" },
    );
    const inView = new IntersectionObserver(
      (entries) => {
        seen = entries.at(-1)!.intersectionRatio;
        update();
      },
      { threshold: [0, 0.01, 0.5, 0.55] },
    );
    near.observe(figure.current);
    inView.observe(figure.current);
    document.addEventListener("visibilitychange", update);
    less.addEventListener("change", update);
    return () => {
      left = true;
      near.disconnect();
      inView.disconnect();
      document.removeEventListener("visibilitychange", update);
      less.removeEventListener("change", update);
      live?.dispose();
    };
  }, [machine, scene, losses]);

  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-model"
      data-graphic-frame="workbench"
      data-graphic-key="model"
      data-model={state}
    >
      <div
        className="pieces-stage"
        data-graphic-stage="flush"
        role="img"
        aria-label={scene.label}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <img
          src={still}
          alt=""
          width={width}
          height={height}
          decoding="async"
          draggable={false}
        />
        <canvas key={losses} ref={canvas} />
        {scene.names.map(({ text, at }) => {
          const [x, y] = project(scene.view, width / height, at);
          return (
            <span
              key={text}
              className="pieces-name"
              style={{
                left: `${(x * 100).toFixed(2)}%`,
                top: `${(y * 100).toFixed(2)}%`,
              }}
            >
              {text}
            </span>
          );
        })}
      </div>
      {state !== "never" && (
        <>
          <p className="pieces-now" aria-live="polite">
            {scene.says(now)}
          </p>
          <div className="pieces-controls">{children(now)}</div>
        </>
      )}
    </figure>
  );
}
