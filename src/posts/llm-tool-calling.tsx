import { Choice } from "~/pieces";
import { Check, Screen } from "~/pieces/screen";
import {
  middle,
  rect,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
} from "~/pieces/server";
import { effectsOf, Flows, mover, System, type Going } from "~/pieces/systems";

// The example folder is in tests/fixtures/llm-tool-calling.
const names = [
  "DemoReplayButton.tsx",
  "NPlusOneQueryDemos.tsx",
  "TableOfContents.tsx",
];

type Step =
  | "question"
  | "call"
  | "decide"
  | "reading"
  | "result"
  | "answer"
  | "done";
type Way = "code" | "model";
type Place = Way | "question" | "call" | "read" | "result" | "answer";
interface State extends Live<Place> {
  step: Step;
  allowed: boolean;
  events: readonly Going<Way>[];
}
const fresh = (allowed: boolean): State => ({
  allowed,
  step: "question",
  events: [],
  lines: [],
  flights: [],
  busy: false,
  focus: "question",
  says: "Your code sends the question and a description of the tool.",
});
const done: State = {
  ...fresh(true),
  step: "done",
  focus: "result",
  says: "Your code read the folder. The model saw the three names.",
};
function useConversation() {
  const { state, set, run, stop } = useServer<Place, State>(done);
  const move = mover<Place, Way, State>(set, { model: 1400, code: 1400 });
  const ask = (allowed: boolean) =>
    run(async (tools) => {
      const { look, pause } = tools;
      set({ ...fresh(allowed), busy: true });
      await pause(1850);
      await move(tools, null, ["code", "model"], {
        to: "model",
        there: { step: "call" },
      });
      await look(
        "call",
        "The model asks to run list_directory on src/components.",
        2450,
      );
      await move(
        tools,
        "The model sends the call and stops.",
        ["model", "code"],
        { to: "code", there: { step: "decide" } },
      );
      await look(
        "code",
        allowed ? "Your code allows the call." : "Your code blocks the call.",
        1650,
      );
      if (allowed) {
        set({ step: "reading" });
        await look("read", "Your code opens the folder.", 1700);
      }
      set({ step: "result" });
      await look(
        "result",
        allowed ? "It finds three files." : "The folder stays closed.",
        1800,
      );
      await move(
        tools,
        allowed
          ? "The file names go back to the model."
          : "The model gets the refusal.",
        ["code", "model"],
        { to: "model", there: { step: "answer" } },
      );
      await move(tools, "The model sends its answer.", ["model", "code"], {
        to: "code",
        there: { step: "done" },
      });
      await look(
        "answer",
        allowed
          ? "The model can now describe the files."
          : "The model can explain why the folder is off limits.",
        1700,
      );
      await look(
        "result",
        allowed
          ? done.says
          : "Your code said no, so the model never saw a file name.",
        0,
      );
    });
  return {
    state,
    ask,
    stop,
    again: () => {
      stop();
      set(fresh(true));
    },
    play: () => void ask(true),
  };
}

interface Layout {
  width: number;
  height: number;
  head: number;
  small: boolean;
}
const wide = { width: 644, height: 386, head: 160, small: false };
const narrow = { width: 342, height: 420, head: 109, small: true };
function Conversation({ l, state }: { l: Layout; state: State }) {
  const { step, allowed, focus, events } = state;
  const { width, height, head, small } = l;
  const code: Box = { x: 8, y: 8, w: head, h: 63 };
  const model: Box = { ...code, x: width - 8 - head };
  const right = code.x + head;
  const { on } = effectsOf(events);
  const call = step !== "question";
  const asked = call && step !== "call";
  const result = asked && step !== "decide" && step !== "reading";
  const answered = step === "answer" || step === "done";
  const labels: Record<Step, readonly [string, string]> = {
    question: ["asking", "ready"],
    call: ["waiting", "asks for files"],
    decide: [allowed ? "allowed" : "blocked", "waiting"],
    reading: ["reading", "waiting"],
    result: [allowed ? "three files" : "blocked", "waiting"],
    answer: ["waiting", "answering"],
    done: ["has answer", "done"],
  };
  const [local, remote] = labels[step];
  const padding = small ? 18 : 24;
  const x = padding + 6;
  const request = small
    ? ['{"name": "list_directory",', ' "arguments": {"path":"src/components"}}']
    : ['{"name": "list_directory", "arguments": {"path": "src/components"}}'];
  const area = (y: number, h: number): Box => ({
    x: padding,
    y,
    w: width - 2 * padding,
    h,
  });
  const question = area(98, 23);
  const json = area(162, small ? 49 : 31);
  const read = area(json.y + json.h + 18, 23);
  const files = area(read.y + 31, allowed ? 62 : 23);
  const answer = area(height - (small ? 56 : 41), small ? 42 : 26);
  const reply = allowed
    ? small
      ? ["A replay button, the N+1 query demos", "and a table of contents."]
      : ["A replay button, the N+1 query demos and a table of contents."]
    : ["Access to the folder was denied."];
  return (
    <>
      <Flows
        lines={[
          {
            points: [
              [right, 32],
              [model.x, 32],
            ],
            lit: call ? 1 : 0,
            events: on("model"),
            trace: true,
          },
          {
            points: [
              [model.x, 49],
              [right, 49],
            ],
            lit: asked ? 1 : 0,
            events: on("code"),
            trace: true,
          },
        ]}
      />
      <System box={code} name="Your code" kind="service" />
      <System box={model} name="Model" kind="model" />
      <g textAnchor="middle">
        <text className="role" x={middle(code)} y={54}>
          {local}
        </text>
        <text className="role" x={middle(model)} y={54}>
          {remote}
        </text>
        <text className="role" x={width / 2} y={21}>
          {result ? "result" : "question"}
        </text>
        <text className="role" x={width / 2} y={70}>
          {answered ? "answer" : "tool call"}
        </text>
      </g>
      <Screen box={{ x: 0, y: 87, w: width, h: height - 87 }} />
      <text className="title" x={x} y={question.y + 17}>
        What files are in src/components?
      </text>
      <text className="aside" x={x} y={148}>
        {call ? "Tool call" : "Available tool"}
      </text>
      {call ? (
        <g className="row" data-hot data-small={small || undefined}>
          <rect {...rect(json)} rx={5} />
          {request.map((line, i) => (
            <text key={line} x={x} y={json.y + 20 + i * 18}>
              {line}
            </text>
          ))}
        </g>
      ) : (
        <text className="title" data-code x={x} y={json.y + 20}>
          list_directory(path)
        </text>
      )}
      <text className="aside" x={x} y={read.y + 16}>
        Result
      </text>
      {allowed && (step === "reading" || result) && (
        <>
          <text className="tick" x={x + 53} y={read.y + 16}>
            fs::read_dir("src/components")
          </text>
          {result && <Check x={width - x - 7} y={read.y + 11} />}
        </>
      )}
      {result &&
        (allowed ? names : ["Blocked by user"]).map((name, i) => (
          <g className="row" key={name}>
            <text x={x} y={files.y + 16 + i * 20}>
              {name}
            </text>
          </g>
        ))}
      <text className="aside" x={x} y={answer.y - 14}>
        Answer
      </text>
      {answered &&
        reply.map((line, i) => (
          <text key={line} className="title" x={x} y={answer.y + 17 + 19 * i}>
            {line}
          </text>
        ))}
      <Spots
        focus={focus}
        boxes={{
          code,
          model,
          question,
          call: json,
          read,
          result: files,
          answer,
        }}
      />
    </>
  );
}

export function ToolCall() {
  const { ask, ...live } = useConversation();
  const { allowed } = live.state;
  return (
    <Stage<Place, State, Layout>
      label={`Your code asks which files are in src/components. The model requests list_directory with that path and stops. ${allowed ? "Your code opens the folder and returns three file names. The model describes the files." : "Your code blocks the request. The model gets only the refusal."}`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Conversation l={l} state={live.state} />}
    >
      <Choice
        label="When the model asks, your code"
        value={allowed ? "yes" : "no"}
        options={[
          { value: "yes", label: "says yes" },
          { value: "no", label: "says no" },
        ]}
        onChange={(answer) => void ask(answer === "yes")}
      />
    </Stage>
  );
}
