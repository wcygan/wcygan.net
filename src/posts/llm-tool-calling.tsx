import {
  conversation,
  line,
  machine,
  move,
  note,
  onPhone,
  Picture,
  place,
  px,
  robot,
  sheet,
  touch,
  union,
  type Scene,
} from "~/pieces";

const asks: Scene = () => {
  const phone = onPhone();
  const step = px(phone ? 42 : 40);
  const talk = conversation(
    [
      [machine("", { id: "code" }), "Your code"],
      [robot({ id: "model" }), "The model"],
    ],
    [
      { from: 0, to: 1, text: "What files are in src/components?" },
      {
        from: 1,
        to: 0,
        text: 'list_directory("src/components")',
        paint: "follow",
      },
      { from: 0, to: 1, text: "Three file names" },
      { from: 1, to: 0, text: "“There are three files: …”" },
    ],
    { apart: px(phone ? 236 : 390), step },
  );
  // Between the second message and the third, the code does what it was asked.
  const top = Math.max(machine("").box[3], robot().box[3]);
  const y = top + 0.3 + step * 2.12;
  const x = -px(phone ? 36 : 78);
  const file = place(sheet("", { id: "file", w: 0.8 }), x, y);
  return union(
    talk,
    file,
    line(
      [
        [file.box[2] + touch(), y],
        [-touch(), y],
      ],
      { arrow: true },
    ),
    ...(phone
      ? []
      : [
          move(
            note("reads the folder", { quiet: true, align: "end" }),
            file.box[0] - px(9),
            y,
          ),
        ]),
  );
};
export const ToolCall = () => (
  <Picture
    scene={asks}
    label="Your code sends a question to the model. The model answers with a request to list a directory. Your code reads the folder and sends back three file names. The model then answers in words."
  />
);
