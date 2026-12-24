import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { draw, fit, type Fitted } from "./draw";
import { between, lasts } from "./motion";
import type { Scene } from "./scene";
import { column, motion, type View } from "./tokens";

export interface PictureProps {
  /**
   * What to draw. Several scenes are moments: the picture moves through them
   * once, when it comes into view, and stays on the last.
   */
  scene: Scene | readonly Scene[];
  /** What the picture says, for readers who cannot see it. */
  label: string;
  /** Look straight down to read, or lean the scene to show how much. */
  view?: View;
  /** Other scenes this picture can change to. It keeps one size for all of them. */
  room?: readonly Scene[];
  /** The widest a record may be, in pixels. */
  largest?: number;
  caption?: ReactNode;
  /** Controls that change the picture. Leave out any that only play it. */
  children?: ReactNode;
}

const list = (scene: Scene | readonly Scene[]): readonly Scene[] =>
  typeof scene === "function" ? [scene] : scene;
const useBeforePaint =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
const calm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One size of the picture. CSS shows the one that suits the page's width. */
function Drawn({
  scenes,
  room,
  label,
  view,
  largest,
  size,
}: {
  scenes: readonly Scene[];
  room: readonly Scene[];
  /** Left out when the words are already on the page. */
  label?: string;
  view: View;
  largest?: number;
  size: "wide" | "narrow";
}) {
  const key = `p${useId().replace(/\W/g, "")}${size[0]}`;
  const svg = useRef<SVGSVGElement>(null);
  const fitted = useMemo(
    () =>
      fit([...scenes, ...room], { view, largest, key, width: column[size] }),
    [scenes, room, view, largest, key, size],
  );
  const last = scenes.length - 1;
  const settled = fitted.drawings[last]!.svg;
  const shown = useRef<{ fitted: Fitted; index: number; svg: string }>(null);
  const stop = useRef<() => void>(undefined);

  /** Move through the moments in order, then rest on the last. */
  const play = (from: number, start = fitted) => {
    stop.current?.();
    const steps = [
      start.groups[from]!,
      ...fitted.groups.slice(start === fitted ? from + 1 : last, last + 1),
    ];
    const element = svg.current;
    if (!element || steps.length < 2) return;
    let frame = 0;
    let step = 1;
    let began: number | undefined;
    const paint = (now: number) => {
      // The reader asked for less movement while a picture was moving.
      if (calm()) return stop.current?.();
      began ??= now;
      const [a, b] = [steps[step - 1]!, steps[step]!];
      const time = now - began;
      const done = time >= lasts(a, b);
      element.innerHTML = done
        ? step === steps.length - 1
          ? settled
          : draw(b, { view, unit: fitted.unit, key, box: fitted.box }).svg
        : draw(between(a, b, time), {
            view,
            unit: fitted.unit,
            key,
            box: fitted.box,
          }).svg;
      if (done) {
        step += 1;
        began = now + motion.pause;
      }
      if (step < steps.length) frame = requestAnimationFrame(paint);
    };
    element.innerHTML = draw(steps[0]!, {
      view,
      unit: fitted.unit,
      key,
      box: fitted.box,
    }).svg;
    frame = requestAnimationFrame(paint);
    stop.current = () => {
      cancelAnimationFrame(frame);
      element.innerHTML = settled;
    };
  };

  // A control changed the picture: move from what was there to what is there now.
  useBeforePaint(() => {
    const before = shown.current;
    shown.current = { fitted, index: last, svg: settled };
    if (!before || before.svg === settled || calm()) return;
    play(before.index, before.fitted);
  }, [settled]);

  // Several moments: play them the first time the picture scrolls into view.
  const moments = scenes.length > 1;
  useEffect(() => {
    const element = svg.current;
    if (!moments || !element || calm() || !("IntersectionObserver" in window))
      return;
    let first = true;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        // In view when the page opened: the reader has already seen how it ends.
        if (first && entry?.isIntersecting) watcher.disconnect();
        else if (entry?.isIntersecting) {
          watcher.disconnect();
          play(0);
        }
        first = false;
      },
      { threshold: 0.6 },
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [moments]);
  useEffect(() => () => stop.current?.(), []);

  const [x, y] = fitted.box;
  return (
    <svg
      ref={svg}
      className={`pieces-drawing pieces-${size}`}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      width={fitted.width}
      height={fitted.height}
      viewBox={`${x.toFixed(1)} ${y.toFixed(1)} ${fitted.width} ${fitted.height}`}
      dangerouslySetInnerHTML={{ __html: settled }}
    />
  );
}

const NONE: readonly Scene[] = [];

/** A picture made of pieces, with its caption and any controls. */
export function Picture({
  scene,
  label,
  view = "flat",
  room = NONE,
  largest,
  caption,
  children,
}: PictureProps) {
  const scenes = useMemo(() => list(scene), [scene]);
  // A picture that can change says so when it does, instead of holding its words.
  const drawn = {
    scenes,
    room,
    label: children ? undefined : label,
    view,
    largest,
  };
  return (
    <figure
      className="pieces-picture"
      data-graphic-frame={children ? "workbench" : "bare"}
    >
      <div
        className="pieces-stage"
        {...(children ? { "data-graphic-stage": "flush" } : {})}
      >
        <Drawn {...drawn} size="wide" />
        <Drawn {...drawn} size="narrow" />
        {children && (
          <p className="pieces-said" aria-live="polite">
            {label}
          </p>
        )}
      </div>
      {children && <div className="pieces-controls">{children}</div>}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
