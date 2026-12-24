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
  BROKERS,
  END,
  FINAL_COUNTS,
  LEADER_OF_PARTITION,
  PHASES,
  RECORDS,
  SEQUENCE,
  shortKey,
  STOPS,
} from "~/demos/kafka-leaders/model";
import type { LeadersReadout } from "~/demos/kafka-leaders/Scene";
import "~/demos/kafka-leaders/leaders.css";

const Scene = lazy(() => import("~/demos/kafka-leaders/Scene"));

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

const FALLBACK = "3D is unavailable. The table lists each leader's records.";

const KEYS_IN_ORDER = [...new Set(SEQUENCE)];

const FINAL: LeadersReadout = {
  phase: PHASES.length - 1,
  counts: [...FINAL_COUNTS],
  cached: true,
  latest: RECORDS.length - 1,
};

/** Keys that have landed on a broker, in first-arrival order. */
const keysOn = (broker: number, count: number) => [
  ...new Set(
    RECORDS.filter((r) => r.broker === broker)
      .slice(0, count)
      .map((r) => r.key),
  ),
];

export function KafkaPartitionLeadersDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [readout, setReadout] = useState<LeadersReadout>({
    phase: 0,
    counts: [0, 0, 0],
    cached: false,
    latest: -1,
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
  const onChange = useCallback((next: LeadersReadout) => setReadout(next), []);

  const pending = !sceneReady && !unavailable;
  const shown = unavailable ? FINAL : readout;
  const latest = shown.latest >= 0 ? RECORDS[shown.latest] : null;

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-leaders-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-partition-leaders-3d"
      data-graphic-kind="canvas"
      data-graphic-label="Partition Leaders"
    >
      <p className="article-graphic-title">Partition Leaders</p>
      <ul className="kafka-leaders-keys" aria-label="Record keys">
        {KEYS_IN_ORDER.map((key) => (
          <li key={key} data-key={key}>
            <i />
            {key}
          </li>
        ))}
      </ul>
      <div
        className="kafka-leaders-stage"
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
      <div className="kafka-leaders-controls">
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
      <div className="kafka-leaders-status">
        <p role="status" aria-live="polite">
          {PHASES[shown.phase].caption}
        </p>
        <table>
          <caption className="sr-only">
            Records each partition leader has received
          </caption>
          <thead>
            <tr>
              <th scope="col">BROKER</th>
              <th scope="col">LEADS</th>
              <th scope="col">RECORDS</th>
              <th scope="col">KEYS</th>
            </tr>
          </thead>
          <tbody>
            {BROKERS.map((broker) => (
              <tr key={broker}>
                <th scope="row" data-broker={broker}>
                  <i />B{broker}
                </th>
                <td>P{LEADER_OF_PARTITION.indexOf(broker)}</td>
                <td>{shown.counts[broker]}</td>
                <td>
                  {keysOn(broker, shown.counts[broker]).map((key) => (
                    <span key={key} data-key={key}>
                      <i />
                      {shortKey(key)}{" "}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="sr-only">
          {latest
            ? `Last sent: ${latest.key} to partition ${latest.partition} on broker ${latest.broker}.`
            : "No records sent yet."}
        </p>
      </div>
    </figure>
  );
}
