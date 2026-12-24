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
import { END, lag, PHASES, STOPS, TOTAL } from "~/demos/kafka-lag/model";
import type { LagReadout } from "~/demos/kafka-lag/Scene";
import "~/demos/kafka-lag/lag.css";

const Scene = lazy(() => import("~/demos/kafka-lag/Scene"));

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

const FALLBACK =
  "3D is unavailable. The table lists each phase's rates and lag.";

const FINAL: LagReadout = {
  phase: PHASES.length - 1,
  logEnd: TOTAL,
  position: TOTAL,
  lag: 0,
};

// Whole-record lag at a phase boundary, for the table's "start → end" column.
const lagAt = (seconds: number) => Math.max(0, Math.round(lag(seconds) - 0.05));
const lagRange = (start: number, end: number) => {
  const from = lagAt(start);
  const to = lagAt(Math.min(end, END) - 1e-3);
  return from === to ? String(from) : `${from} → ${to}`;
};

export function KafkaConsumerLagDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [readout, setReadout] = useState<LagReadout>({
    phase: 0,
    logEnd: 2,
    position: 2,
    lag: 0,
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
  const onChange = useCallback((next: LagReadout) => setReadout(next), []);

  const pending = !sceneReady && !unavailable;
  const shown = unavailable ? FINAL : readout;
  const phase = PHASES[shown.phase];

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-lag-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-consumer-lag"
      data-graphic-kind="canvas"
      data-graphic-label="Consumer Lag"
    >
      <p className="article-graphic-title">Consumer Lag</p>
      <div
        className="kafka-lag-stage"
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
      <div className="kafka-lag-controls">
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
      <div className="kafka-lag-status">
        <p role="status" aria-live="polite">
          {phase.caption}
        </p>
        <p className="kafka-lag-readout">
          log end {shown.logEnd} · consumer at {shown.position} · lag{" "}
          {shown.lag}
        </p>
        <table>
          <caption className="sr-only">
            Producer and consumer rates and lag in each phase
          </caption>
          <thead>
            <tr>
              <th scope="col">PHASE</th>
              <th scope="col">WRITES</th>
              <th scope="col">READS</th>
              <th scope="col">LAG</th>
            </tr>
          </thead>
          <tbody>
            {PHASES.map((row, i) => (
              <tr
                key={row.id}
                aria-current={i === shown.phase ? "step" : undefined}
              >
                <th scope="row">{row.label}</th>
                <td>{row.writes}/s</td>
                <td>{row.reads}/s</td>
                <td>{lagRange(row.start, row.end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
