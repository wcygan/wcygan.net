import { bars, onPhone, Picture, px, type Scene } from "~/pieces";

const keys = [
  ["theme", 18],
  ["language", 12],
  ["timezone", 7],
  ["currency", 4],
  ["avatar", 1],
] as const;
const asked = 3;

const busiest: Scene = () => {
  return bars(
    keys.map(([name, value], i) => ({
      name,
      value,
      text: String(value),
      paint: i < asked ? "follow" : "record",
    })),
    { length: px(onPhone() ? 250 : 380) },
  );
};
export const Busiest = () => (
  <Picture
    scene={busiest}
    label="Reads of five keys in the last day: theme 18, language 12, timezone 7, currency 4, avatar 1. The busiest three are orange."
  />
);
