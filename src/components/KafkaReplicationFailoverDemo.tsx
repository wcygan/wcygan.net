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
  MIN_IN_SYNC,
  PHASES,
  snapshot,
  STOPS,
  type Snapshot,
} from "~/demos/kafka-failover/model";
import "~/demos/kafka-failover/failover.css";

const Scene = lazy(() => import("~/demos/kafka-failover/Scene"));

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
  "3D is unavailable. The table lists each broker's role, sync state, and records.";
const FINAL = snapshot(END);

const ROLE = {
  leader: "leader",
  follower: "follower",
  replica: "replica",
  crashed: "crashed",
};

export function KafkaReplicationFailoverDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [readout, setReadout] = useState<Snapshot>(() => snapshot(0));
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
    } else {
      setDone(false);
    }
  }, []);
  const onChange = useCallback((next: Snapshot) => setReadout(next), []);

  const pending = !sceneReady && !unavailable;
  const shown = unavailable ? FINAL : readout;
  const phase = PHASES[shown.phase];
  const acked = shown.results.filter((r) => r.ok).map((r) => r.record);
  const rejected = shown.results.filter((r) => !r.ok).map((r) => r.record);

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-failover-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-replication-failover-3d"
      data-graphic-kind="canvas"
      data-graphic-label="Replication and Failover"
    >
      <p className="article-graphic-title">Replication and Failover</p>
      <div
        className="kafka-failover-stage"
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
      <div className="kafka-failover-controls">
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
      <div className="kafka-failover-status">
        <p role="status" aria-live="polite">
          {phase.caption}
        </p>
        <p className="kafka-failover-readout">
          acks=all · min.insync.replicas={MIN_IN_SYNC} · {shown.isr} in sync
          {acked.length > 0 && ` · acknowledged ${acked.join(", ")}`}
          {rejected.length > 0 && ` · rejected ${rejected.join(", ")}`}
        </p>
        <table>
          <caption className="sr-only">
            Each broker's role, sync state, and stored records for P0
          </caption>
          <thead>
            <tr>
              <th scope="col">BROKER</th>
              <th scope="col">ROLE</th>
              <th scope="col">ISR</th>
              <th scope="col">RECORDS</th>
            </tr>
          </thead>
          <tbody>
            {shown.brokers.map((row) => (
              <tr key={row.broker}>
                <th scope="row">B{row.broker}</th>
                <td data-role={row.role}>{ROLE[row.role]}</td>
                <td data-sync={row.sync}>
                  {row.sync === "suspect" ? "in sync?" : row.sync}
                </td>
                <td>{row.records.join(" ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
