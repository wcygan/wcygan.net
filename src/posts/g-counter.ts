/** Each server owns one component of a grow-only counter. */
export type Server = "A" | "B";
export type Counts = Readonly<Record<Server, number>>;
export type Copies = Readonly<Record<Server, Counts>>;

export const total = ({ A, B }: Counts) => A + B;
export const count = (copies: Copies, server: Server): Copies => {
  const here = copies[server];
  return { ...copies, [server]: { ...here, [server]: here[server] + 1 } };
};
export const merge = (here: Counts, incoming: Counts): Counts => ({
  A: Math.max(here.A, incoming.A),
  B: Math.max(here.B, incoming.B),
});
/** Each message is a snapshot taken before either server hears back. */
export const exchange = (copies: Copies, messages: Copies): Copies => ({
  A: merge(copies.A, messages.B),
  B: merge(copies.B, messages.A),
});
