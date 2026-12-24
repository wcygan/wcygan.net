import {
  SPLIT_LAST_STEP,
  splitSnapshot,
} from "~/demos/sharding-versus-partitioning/model";
import { SplitScene } from "~/demos/sharding-versus-partitioning/Scene";
import { useTemporalPlayback } from "~/demos/temporal-2d/playback";
import { StepFigure } from "~/demos/temporal-2d/StepFigure";

export function PartitionsAndShardsDemo() {
  const playback = useTemporalPlayback(SPLIT_LAST_STEP);
  return (
    <StepFigure
      title="Partitions and shards"
      playback={playback}
      statusTitle={splitSnapshot(playback.step).query.title}
    >
      <SplitScene playback={playback} />
    </StepFigure>
  );
}
