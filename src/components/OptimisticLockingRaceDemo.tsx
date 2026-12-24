import { RACE_LAST_STEP, raceSnapshot } from "~/demos/optimistic-locking/model";
import { RaceScene } from "~/demos/optimistic-locking/Scene";
import { useTemporalPlayback } from "~/demos/temporal-2d/playback";
import { StepFigure } from "~/demos/temporal-2d/StepFigure";
import "~/demos/optimistic-locking/styles.css";

export function OptimisticLockingRaceDemo() {
  const playback = useTemporalPlayback(RACE_LAST_STEP);
  return (
    <StepFigure
      title="Two steps save one order"
      playback={playback}
      statusTitle={raceSnapshot(playback.step).title}
    >
      <RaceScene playback={playback} />
    </StepFigure>
  );
}
