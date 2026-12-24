import {
  POOL_LAST_STEP,
  poolSnapshot,
} from "~/demos/connection-pool-exhaustion/model";
import { PoolScene } from "~/demos/connection-pool-exhaustion/Scene";
import { useTemporalPlayback } from "~/demos/temporal-2d/playback";
import { StepFigure } from "~/demos/temporal-2d/StepFigure";
import "~/demos/connection-pool-exhaustion/styles.css";

export function ConnectionPoolExhaustionDemo() {
  const playback = useTemporalPlayback(POOL_LAST_STEP);
  return (
    <StepFigure
      title="Connection pool exhaustion"
      playback={playback}
      statusTitle={poolSnapshot(playback.step).title}
    >
      <PoolScene playback={playback} />
    </StepFigure>
  );
}
