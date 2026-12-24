import { type Bounds, route } from "~/demos/temporal-2d/geometry";
import type { TemporalPlayback } from "~/demos/temporal-2d/playback";
import {
  Label,
  Node,
  SvgScene,
  type Tone,
  Wire,
} from "~/demos/temporal-2d/Svg";
import { type RaceLane, raceSnapshot } from "./model";

const HEIGHT = 474;

function writeTone(rowsChanged: number | null): Tone {
  if (rowsChanged === null) return "active";
  return rowsChanged === 1 ? "success" : "failure";
}

function Field({
  bounds,
  row,
  name,
  value,
  tone,
}: {
  bounds: Bounds;
  row: number;
  name: string;
  value: string;
  tone: Tone;
}) {
  const y = bounds.y + 50 + row * 24;
  return (
    <g className={`temporal-tone-${tone}`}>
      <rect
        className="race-field-mark"
        x={bounds.x + 12}
        y={y - 12}
        width={4}
        height={15}
      />
      <Label x={bounds.x + 24} y={y}>
        {name}
      </Label>
      <Label x={bounds.x + bounds.width - 12} y={y} align="end">
        {value}
      </Label>
    </g>
  );
}

function Lane({
  lane,
  step,
  x,
  width,
  playback,
}: {
  lane: RaceLane;
  step: number;
  x: number;
  width: number;
  playback: TemporalPlayback;
}) {
  const { compact } = playback;
  const { checksVersion, row, a, b, receiptLost, bothSaved } = lane;
  const stepA: Bounds = { x, y: 38, width, height: 84 };
  const order: Bounds = { x, y: 176, width, height: 114 };
  const stepB: Bounds = { x, y: 344, width, height: 84 };
  // On a phone, an unset field has no room for the word.
  const shown = (value: string) =>
    compact && value === "pending" ? "–" : value;
  const lines = ({ readVersion, rowsChanged }: RaceLane["a"]) => [
    checksVersion ? `read version ${readVersion}` : "read the order",
    ...(rowsChanged === null
      ? []
      : [`${rowsChanged} ${rowsChanged === 1 ? "row" : "rows"} changed`]),
  ];
  // On a phone, only the condition that differs between the lanes fits.
  const where = (version: number) => {
    if (compact) return checksVersion ? `version = ${version}` : "id = 42";
    return `WHERE id = 42${checksVersion ? ` AND version = ${version}` : ""}`;
  };

  return (
    <g>
      <Label x={x} y={22} size="title">
        {checksVersion
          ? compact
            ? "VERSION CHECK"
            : "WITH A VERSION CHECK"
          : compact
            ? "NO CHECK"
            : "WITHOUT A VERSION CHECK"}
      </Label>
      <Wire
        points={route(stepA, "bottom", order, "top")}
        tone={step >= 1 ? "muted" : "active"}
        label={where(a.readVersion)}
        labelAt={[x + width / 2, 153]}
        packet={step === 0}
        playback={playback}
      />
      <Wire
        points={route(stepB, "top", order, "bottom")}
        tone={b.rowsChanged === 0 ? "failure" : "muted"}
        label={where(b.readVersion)}
        labelAt={[x + width / 2, 322]}
        packet={step === 1 || (checksVersion && step === 3)}
        playback={playback}
      />
      <Node
        bounds={stepA}
        title={compact ? "STEP A" : "STEP A · RECEIPT"}
        lines={lines(a)}
        tone={writeTone(a.rowsChanged)}
      />
      <Node
        bounds={order}
        title="ORDER 42"
        tone={receiptLost ? "failure" : bothSaved ? "success" : "durable"}
      >
        <Field
          bounds={order}
          row={0}
          name="receipt"
          value={shown(row.receipt)}
          tone={
            receiptLost
              ? "failure"
              : row.receipt === "sent"
                ? "success"
                : "muted"
          }
        />
        <Field
          bounds={order}
          row={1}
          name="plan"
          value={shown(row.plan)}
          tone={row.plan === "active" ? "success" : "muted"}
        />
        {checksVersion && (
          <Field
            bounds={order}
            row={2}
            name="version"
            value={String(row.version)}
            tone="durable"
          />
        )}
      </Node>
      <Node
        bounds={stepB}
        title={compact ? "STEP B" : "STEP B · PLAN"}
        lines={lines(b)}
        tone={writeTone(b.rowsChanged)}
      />
      <Label x={x} y={458} size="title">
        {receiptLost ? "× RECEIPT LOST" : bothSaved ? "✓ BOTH SAVED" : ""}
      </Label>
    </g>
  );
}

export function RaceScene({ playback }: { playback: TemporalPlayback }) {
  const { step, title, lanes } = raceSnapshot(playback.step);
  const { compact } = playback;
  return (
    <SvgScene
      width={compact ? 320 : 600}
      height={HEIGHT}
      label={`${title}. ${lanes
        .map(
          ({ checksVersion, row }) =>
            `${checksVersion ? "With" : "Without"} a version check, the receipt is ${row.receipt} and the plan is ${row.plan}.`,
        )
        .join(" ")}`}
    >
      {lanes.map((lane, index) => (
        <Lane
          key={String(lane.checksVersion)}
          lane={lane}
          step={step}
          x={12 + index * (compact ? 156 : 300)}
          width={compact ? 140 : 276}
          playback={playback}
        />
      ))}
    </SvgScene>
  );
}
