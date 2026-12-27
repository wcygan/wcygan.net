import { useEffect, useRef, useState } from "react";
import frames from "~/data/hotdog-frames.json";

const FRAME_LIST = Object.values(frames as Record<string, string[]>);
const FRAME_MS = 33;

export function RotatingHotdog() {
  const [i, setI] = useState(0);
  const picture = useRef<HTMLElement>(null);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = typeof IntersectionObserver !== "function";
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (t - last >= FRAME_MS) {
        setI((j) => (j + 1) % FRAME_LIST.length);
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (motion.matches) setI(0);
      else if (visible) raf = requestAnimationFrame(tick);
    };
    const observer = visible
      ? null
      : new IntersectionObserver((entries) => {
          visible = entries.at(-1)!.isIntersecting;
          sync();
        });
    motion.addEventListener?.("change", sync);
    if (observer) observer.observe(picture.current!);
    else sync();
    return () => {
      observer?.disconnect();
      motion.removeEventListener?.("change", sync);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const lines = FRAME_LIST[i];

  return (
    <figure
      ref={picture}
      className="rotating-hotdog"
      aria-label="A rotating hot dog drawn with colored ASCII characters."
    >
      <pre aria-hidden="true">
        {lines.map((line, k) => (
          <div key={k} dangerouslySetInnerHTML={{ __html: line || "&nbsp;" }} />
        ))}
      </pre>
    </figure>
  );
}
