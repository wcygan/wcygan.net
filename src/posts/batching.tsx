import {
  coin,
  gone,
  grid,
  note,
  onPhone,
  over,
  Picture,
  px,
  row,
  column,
  type Scene,
} from "~/pieces";

/** Each coin is ten dollars. */
const coins = (paid: number) =>
  row(
    Array.from({ length: 4 }, (_, i) =>
      coin(i < paid ? (paid < 4 ? { paint: "follow" } : {}) : gone),
    ),
    { gap: 0.2 },
  );
const cost: Scene = () => {
  const ways = [
    { name: "Answered right away", paid: 4 },
    { name: "Answered within a day", paid: 2 },
  ].map(({ name, paid }) => ({
    name: note(name),
    price: row([coins(paid), note(`$${paid * 10}`, { mono: true })], {
      gap: px(16),
    }),
  }));
  return onPhone()
    ? column(
        ways.map(({ name, price }) => over(price, name, 8)),
        { gap: 0.6 },
      )
    : grid(
        ways.map(({ name, price }) => [name, price]),
        { gap: [px(28), 0.34] },
      );
};
export const Cost = () => (
  <Picture
    scene={cost}
    label="The same job costs four coins, or $40, when it is answered right away, and two coins, or $20, when it is answered within a day."
  />
);
