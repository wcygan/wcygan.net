import {
  cloud,
  link,
  move,
  note,
  onPhone,
  phone,
  Picture,
  place,
  px,
  robot,
  tunnel,
  union,
  type Scene,
} from "~/pieces";

/** One phone, one robot, and two ways between them. */
const ways: Scene = () => {
  const narrow = onPhone();
  const half = px(narrow ? 132 : 244);
  const aside = 1.9;
  const you = phone({ id: "phone" });
  const worker = place(robot({ id: "robot", paint: "follow" }), half * 2, 0);
  const above = place(cloud("", { id: "cloud" }), half, -aside);
  const below = place(tunnel({ id: "tunnel" }), half, aside);
  return union(
    you,
    worker,
    above,
    below,
    link("phone", "cloud", { exit: "top", enter: "left" }),
    link("cloud", "robot", { exit: "right", enter: "top" }),
    link("phone", "tunnel", { exit: "bottom", enter: "left" }),
    link("tunnel", "robot", { exit: "right", enter: "bottom" }),
    place(
      note(["ChatGPT Desktop"], { align: "middle" }),
      half,
      above.box[1] - px(16),
    ),
    place(
      note(["Rex, over Tailscale"], { align: "middle" }),
      half,
      below.box[3] + px(16),
    ),
    move(note("You", { quiet: true }), you.box[2] + px(12), 0),
    move(
      note(narrow ? "Your robot" : "Your robot, on a machine that stays on", {
        quiet: true,
        align: "end",
      }),
      worker.box[0] - px(12),
      0,
    ),
  );
};
export const Ways = () => (
  <Picture
    scene={ways}
    label="Two ways from your phone to a robot on a machine that stays on: ChatGPT Desktop goes through the cloud, and Rex goes over Tailscale."
  />
);
