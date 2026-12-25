import { DemoSceneLoading, useSceneReady } from "./DemoSceneLoading";
import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { countsAt, END, PHASES, STOPS } from "~/demos/kafka-independent/model";
import type { Readout } from "~/demos/kafka-independent/Scene";
import "~/demos/kafka-independent/independent.css";

const Scene = lazy(() => import("~/demos/kafka-independent/Scene"));

class SceneBoundary extends Component<
  { children: ReactNode; onFailed: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailed();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const FALLBACK = "3D is unavailable. Follow both paths in the table.";

const FINAL: Readout = { ...countsAt(END), phase: PHASES.length - 1 };

export function KafkaIndependentProcessingDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [readout, setReadout] = useState<Readout>({
    ...countsAt(0),
    phase: 0,
  });
  const [done, setDone] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  const [view, setView] = useState(0);
  const active = sceneReady && visible && documentVisible;
  const running = active && !reduced && (playing || stepping);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(media.matches);
      if (media.matches) {
        setPlaying(false);
        setStepping(false);
        setStopAt(END);
      }
    };
    update();
    media.addEventListener("change", update);
    const visibility = () => setDocumentVisible(!document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.5);
        if (entry.isIntersecting) setLoaded(true);
      },
      { threshold: [0, 0.5] },
    );
    if (figure.current) observer.observe(figure.current);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  const onStop = useCallback((seconds: number) => {
    setStepping(false);
    if (seconds >= END - 1e-9) {
      setPlaying(false);
      setDone(true);
    }
  }, []);
  const onChange = useCallback((next: Readout) => setReadout(next), []);

  const pending = !sceneReady && !unavailable;
  const counts = unavailable ? FINAL : readout;

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-independent-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-independent-processing"
      data-graphic-kind="canvas"
      data-graphic-label="Independent Processing"
    >
      <p className="article-graphic-title">Independent Processing</p>
      <div
        className="kafka-independent-stage"
        data-graphic-stage="flush"
        data-scene-loading={pending}
        aria-hidden="true"
      >
        {pending && <DemoSceneLoading />}
        {unavailable ? (
          <p className="kafka-scene-fallback">{FALLBACK}</p>
        ) : loaded ? (
          <SceneBoundary onFailed={markUnavailable}>
            <Suspense fallback={null}>
              <Scene
                onReady={markReady}
                onUnavailable={markUnavailable}
                running={running}
                stopAt={stopAt}
                resetKey={resetKey}
                reduced={reduced}
                view={view}
                onStop={onStop}
                onChange={onChange}
              />
            </Suspense>
          </SceneBoundary>
        ) : null}
      </div>
      <div className="kafka-independent-controls">
        <div>
          <button
            type="button"
            disabled={pending || unavailable || reduced || done}
            onClick={() => {
              setStepping(false);
              setStopAt(END);
              setPlaying((p) => !p);
            }}
          >
            {playing && !done ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            disabled={pending || unavailable || done}
            onClick={() => {
              setPlaying(false);
              setStopAt(STOPS[readout.phase] ?? END);
              setStepping(true);
            }}
          >
            Step
          </button>
          <button
            type="button"
            disabled={pending || unavailable}
            onClick={() => {
              setDone(false);
              setResetKey((k) => k + 1);
              setStopAt(reduced ? 0 : END);
              setStepping(false);
              setPlaying(!reduced);
            }}
          >
            Replay
          </button>
        </div>
        <button
          type="button"
          disabled={pending || unavailable}
          onClick={() => setView((v) => v + 1)}
        >
          Reset view
        </button>
      </div>
      <div className="kafka-independent-status">
        <p role="status" aria-live="polite">
          {PHASES[counts.phase].caption}
        </p>
        <table>
          <caption className="sr-only">
            Order outcomes on each path and Analytics lag
          </caption>
          <thead>
            <tr>
              <th scope="col">PATH</th>
              <th scope="col">OK</th>
              <th scope="col">FAILED</th>
              <th scope="col">LAG</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">direct call</th>
              <td>{counts.ok}</td>
              <td data-failed={counts.failed > 0 || undefined}>
                {counts.failed}
              </td>
              <td>–</td>
            </tr>
            <tr>
              <th scope="row">through kafka</th>
              <td>{counts.appended}</td>
              <td>0</td>
              <td data-lag={counts.lag > 0 || undefined}>{counts.lag}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </figure>
  );
}
