import { useState } from "react";
import {
  IDEMPOTENCY_LAST_STEP,
  RECOVERY_LAST_STEP,
  WAITING_LAST_STEP,
  type RetryOutcome,
  idempotencySnapshot,
  recoverySnapshot,
  retrySnapshot,
  signalSnapshot,
  timerSnapshot,
  workflowSnapshot,
} from "~/demos/temporal-2d/model";
import { useTemporalPlayback } from "~/demos/temporal-2d/playback";
import {
  IdempotencyScene,
  RecoveryScene,
  RetryScene,
  SignalScene,
  TimerScene,
  WorkflowScene,
} from "~/demos/temporal-2d/Scenes";
import { StepFigure as Figure } from "~/demos/temporal-2d/StepFigure";

export function TemporalRecoveryDemo() {
  const playback = useTemporalPlayback(RECOVERY_LAST_STEP);
  const state = recoverySnapshot(playback.step);
  return (
    <Figure
      title="A crash between order steps"
      playback={playback}
      statusTitle={state.title}
    >
      <RecoveryScene playback={playback} />
    </Figure>
  );
}

export function TemporalWorkflowDemo() {
  const playback = useTemporalPlayback(8);
  const state = workflowSnapshot(playback.step);
  return (
    <Figure
      title="Workflow and Activities"
      playback={playback}
      statusTitle={state.title}
    >
      <WorkflowScene playback={playback} />
    </Figure>
  );
}

export function TemporalTimerDemo() {
  const playback = useTemporalPlayback(WAITING_LAST_STEP);
  const state = timerSnapshot(playback.step);
  return (
    <Figure
      title="A durable timer"
      playback={playback}
      statusTitle={state.title}
    >
      <TimerScene playback={playback} />
    </Figure>
  );
}

export function TemporalSignalDemo() {
  const playback = useTemporalPlayback(WAITING_LAST_STEP);
  const state = signalSnapshot(playback.step);
  return (
    <Figure
      title="Approval by Signal"
      playback={playback}
      statusTitle={state.title}
    >
      <SignalScene playback={playback} />
    </Figure>
  );
}

export function TemporalRetryDemo() {
  const [outcome, setOutcome] = useState<RetryOutcome>("success");
  const playback = useTemporalPlayback(7);
  const state = retrySnapshot(playback.step, outcome);
  const options = (
    <div
      className="temporal-demo-options"
      role="group"
      aria-label="Retry outcome"
    >
      {(
        [
          { value: "success", label: "Third attempt succeeds" },
          { value: "exhausted", label: "All attempts time out" },
        ] as const
      ).map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={outcome === option.value}
          onClick={() => {
            setOutcome(option.value);
            playback.replay();
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
  const facts = (
    <dl className="temporal-demo-facts">
      <div>
        <dt>Start-To-Close</dt>
        <dd>5s</dd>
      </div>
      <div>
        <dt>Initial backoff</dt>
        <dd>1s</dd>
      </div>
      <div>
        <dt>Coefficient</dt>
        <dd>×2</dd>
      </div>
      <div>
        <dt>Maximum Attempts</dt>
        <dd>3 total</dd>
      </div>
    </dl>
  );
  return (
    <Figure
      title="Timeout, backoff, retry"
      playback={playback}
      statusTitle={state.title}
      options={options}
      facts={facts}
    >
      <RetryScene playback={playback} outcome={outcome} />
    </Figure>
  );
}

export function TemporalIdempotencyDemo() {
  const playback = useTemporalPlayback(IDEMPOTENCY_LAST_STEP);
  const state = idempotencySnapshot(playback.step);
  return (
    <Figure
      title="One payment, two attempts"
      playback={playback}
      statusTitle={state.title}
    >
      <IdempotencyScene playback={playback} />
    </Figure>
  );
}
