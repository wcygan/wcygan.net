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
  LANE_TITLE,
  LANES,
  laneReadout,
  PHASES,
  STOPS,
} from "~/demos/kafka-committed/model";
import type { CommittedReadout } from "~/demos/kafka-committed/Scene";
import "~/demos/kafka-committed/committed.css";

const Scene = lazy(() => import("~/demos/kafka-committed/Scene"));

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
  "3D is unavailable. The table compares both consumers after the crash.";

const readoutAt = (seconds: number): CommittedReadout => ({
  phase: PHASES.length - 1,
  lanes: {
    after: laneReadout("after", seconds),
    before: laneReadout("before", seconds),
  },
});

export function KafkaCommittedOffsetsDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [readout, setReadout] = useState<CommittedReadout>(() => ({
    ...readoutAt(0),
    phase: 0,
  }));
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
  const onChange = useCallback(
    (next: CommittedReadout) => setReadout(next),
    [],
  );

  const pending = !sceneReady && !unavailable;
  const shown = unavailable ? readoutAt(END) : readout;

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-committed-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-committed-offsets"
      data-graphic-kind="canvas"
      data-graphic-label="Committed Offsets"
    >
      <p className="article-graphic-title">Committed Offsets</p>
      <div
        className="kafka-committed-stage"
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
      <div className="kafka-committed-controls">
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
      <div className="kafka-committed-status">
        <p role="status" aria-live="polite">
          {PHASES[shown.phase].caption}
        </p>
        <table>
          <caption className="sr-only">
            Both consumers' committed offset, position, and what the crash cost
          </caption>
          <thead>
            <tr>
              <th scope="col">CONSUMER</th>
              <th scope="col">COMMITTED</th>
              <th scope="col">POSITION</th>
              <th scope="col">REPLAYED</th>
              <th scope="col">SKIPPED</th>
            </tr>
          </thead>
          <tbody>
            {LANES.map((lane) => {
              const row = shown.lanes[lane];
              return (
                <tr key={lane}>
                  <th scope="row" data-lane={lane}>
                    <i />
                    <span className="kafka-committed-long">
                      {LANE_TITLE[lane].toLowerCase()}
                    </span>
                    <span className="kafka-committed-short">commit {lane}</span>
                  </th>
                  <td>{row.committed}</td>
                  <td>{row.crashed ? "crashed" : row.position}</td>
                  <td data-cost={row.twice > 0 ? "twice" : undefined}>
                    {row.twice}
                  </td>
                  <td data-cost={row.skipped > 0 ? "skipped" : undefined}>
                    {row.skipped}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
