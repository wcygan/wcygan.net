import { type ReactNode, useId } from "react";
import type { TemporalPlayback } from "./playback";
import "~/demos/temporal-palette.css";
import "./styles.css";

/** Title, stage, playback controls, and current state for a step-by-step SVG figure. */
export function StepFigure({
  title,
  playback,
  statusTitle,
  children,
  options,
  facts,
}: {
  title: string;

  playback: TemporalPlayback;
  statusTitle: string;

  children: ReactNode;
  options?: ReactNode;
  facts?: ReactNode;
}) {
  const titleId = useId();

  return (
    <figure
      ref={playback.ref}
      className="temporal-demo"
      data-graphic-frame="workbench"
      data-graphic-kind="svg"
      data-graphic-label={title}
      aria-labelledby={titleId}
      data-playback={
        playback.reduced
          ? "reduced"
          : playback.playing && !playback.complete
            ? "playing"
            : "paused"
      }
    >
      <header className="temporal-demo-header">
        <p className="article-graphic-title" id={titleId}>
          {title}
        </p>
      </header>
      {options}
      {facts}
      <div className="temporal-demo-stage" data-graphic-stage="padded">
        {children}
      </div>
      <div
        className="temporal-demo-controls"
        role="group"
        aria-label={`${title} controls`}
      >
        <button
          type="button"
          onClick={playback.next}
          disabled={playback.complete}
        >
          Next step
        </button>
        <button
          type="button"
          onClick={playback.toggle}
          disabled={playback.reduced || playback.complete}
        >
          {playback.playing && !playback.complete ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={playback.replay}>
          Replay
        </button>
        <span className="temporal-demo-count">
          {playback.step} / {playback.last}
        </span>
      </div>

      <div
        className="temporal-demo-status"
        role="status"
        aria-live={playback.playing ? "off" : "polite"}
        aria-atomic="true"
      >
        <p className="temporal-demo-status-title">{statusTitle}</p>
      </div>
    </figure>
  );
}
