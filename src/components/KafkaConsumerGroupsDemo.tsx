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
  GROUPS,
  PHASES,
  STOPS,
  stateAt,
  summary,
  type GroupsState,
} from "~/demos/kafka-groups/model";
import "~/demos/kafka-groups/groups.css";

const Scene = lazy(() => import("~/demos/kafka-groups/Scene"));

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
  "3D is unavailable. Follow each partition's owner in the table.";

export function KafkaConsumerGroupsDemo() {
  const { ready: sceneReady, onReady: markReady } = useSceneReady();
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const figure = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [stopAt, setStopAt] = useState(END);
  const [resetKey, setResetKey] = useState(0);
  const [state, setState] = useState<GroupsState>(() => stateAt(0));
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

  const pending = !sceneReady && !unavailable;
  // The scene reports landed and read counts as they change on screen.
  const shown = unavailable ? FINAL : state;
  const rows = summary(shown);

  return (
    <figure
      ref={figure}
      aria-busy={pending}
      className="kafka-groups-demo"
      data-graphic-frame="workbench"
      data-graphic-key="kafka-consumer-groups"
      data-graphic-kind="canvas"
      data-graphic-label="Consumer Groups"
    >
      <p className="article-graphic-title">Consumer Groups</p>
      <div
        className="kafka-groups-stage"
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
                onChange={setState}
              />
            </Suspense>
          </SceneBoundary>
        ) : null}
      </div>
      <div className="kafka-groups-controls">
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
              setStopAt(STOPS[shown.phase] ?? END);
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
      <div className="kafka-groups-status-text">
        <p role="status" aria-live="polite">
          {PHASES[shown.phase].caption}
        </p>
        <table>
          <caption className="sr-only">
            Each group's owner and next offset in every partition
          </caption>
          <thead>
            <tr>
              <th scope="col">PARTITION</th>
              <th scope="col">LOG END</th>
              {GROUPS.map((group) => (
                <th key={group} scope="col">
                  {GROUP_LABEL[group].toUpperCase()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.partition}>
                <th scope="row">P{row.partition}</th>
                <td>{row.logEnd}</td>
                {GROUPS.map((group) => (
                  <td
                    key={group}
                    data-member={`${group}-${row[group].owner.name}`}
                  >
                    <i />
                    <span className="kafka-groups-word">member </span>
                    {row[group].owner.name} · {row[group].read}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
