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
import {
  END,
  FINAL,
  GROUP_LABEL,
  phaseAt,
  PHASES,
  stateAt,
  STOPS,
  summary,
  type RetainedState,
} from "~/demos/kafka-retained/model";
import "~/demos/kafka-retained/retained.css";

const Scene = lazy(() => import("~/demos/kafka-retained/Scene"));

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

const FALLBACK = "3D is unavailable. Follow each group's offset in the table.";

export function KafkaRetainedRecordsDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [shown, setShown] = useState<{ state: RetainedState; phase: number }>(
    () => ({ state: stateAt(0), phase: 0 }),
  );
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
  // The scene reports each whole record as it lands or is read.
  const onChange = useCallback(
    (state: RetainedState, seconds: number) =>
      setShown({ state, phase: phaseAt(seconds) }),
    [],
  );
  const pending = !sceneReady && !unavailable;
  const current = unavailable
    ? { state: FINAL, phase: PHASES.length - 1 }
    : shown;
  const rows = summary(current.state);

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-retained-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-retained-records"
      data-graphic-kind="canvas"
      data-graphic-label="Consumer positions"
    >
      <p className="article-graphic-title">Consumer positions</p>
      <div
        className="kafka-retained-stage"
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
      <div className="kafka-retained-controls">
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
              setStopAt(STOPS[current.phase] ?? END);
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
      <div className="kafka-retained-status">
        <p role="status" aria-live="polite">
          {PHASES[current.phase].caption}
        </p>
        <table>
          <caption className="sr-only">
            Consumer group offsets for partition 0
          </caption>
          <thead>
            <tr>
              <th scope="col">GROUP</th>
              <th scope="col">CURRENT-OFFSET</th>
              <th scope="col">LOG-END-OFFSET</th>
              <th scope="col">LAG</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.group}>
                <th scope="row">
                  <i data-group={row.group} />
                  {GROUP_LABEL[row.group].toLowerCase()}
                </th>
                <td>{row.current}</td>
                <td>{row.logEnd}</td>
                <td>{row.lag}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
