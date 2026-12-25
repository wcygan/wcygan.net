/** @vitest-environment jsdom */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OpenStreetMap } from "./OpenStreetMap";

/** What the browser tells about its requests. */
let report: (entries: { name: string; responseStatus: number }[]) => void;

beforeEach(() => {
  // A map as wide as the text, for a reader who wants less movement.
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(644);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(420);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      constructor(tell: (list: { getEntries: () => unknown[] }) => void) {
        report = (entries) => tell({ getEntries: () => entries });
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const pictures = () =>
  [...document.querySelectorAll<HTMLImageElement>(".leaflet-tile")].map(
    ({ src }) => src,
  );
const lines = () =>
  [...document.querySelectorAll(".osm-requests > div")].map(
    (line) => line.textContent,
  );
const squares = () => [...document.querySelectorAll(".osm-squares > div")];
const says = () => document.querySelector(".pieces-now")!.textContent;
const showSquares = () => fireEvent.click(screen.getByRole("switch"));
/** The left arrow key, with Shift for three times as far: 240 pixels. */
const moveLeft = () => {
  fireEvent.focus(document.querySelector(".osm-map")!);
  fireEvent.keyDown(document, { keyCode: 37, shiftKey: true });
};
async function open() {
  render(<OpenStreetMap />);
  await waitFor(() => expect(pictures().length).toBeGreaterThan(0));
}

it("asks for the 12 pictures that show, and for no others", async () => {
  await open();
  const columns = [35208, 35209, 35210, 35211];
  expect(pictures().toSorted()).toEqual(
    columns.flatMap((column) =>
      [21491, 21492, 21493].map(
        (row) => `https://tile.openstreetmap.org/16/${column}/${row}.png`,
      ),
    ),
  );
  expect(says()).toBe(
    "12 squares fill the map, so the browser asked for 12 pictures.",
  );
});

it("puts a border around every picture, with its address", async () => {
  await open();
  expect(squares()).toHaveLength(0);
  showSquares();
  expect(squares()).toHaveLength(12);
  const addresses = squares()
    .map((square) => square.textContent!.replace("\n", ""))
    .filter(Boolean);
  expect(addresses).toContain("16/35209/21492");
  for (const address of addresses)
    expect(pictures()).toContain(
      `https://tile.openstreetmap.org/${address}.png`,
    );
  showSquares();
  expect(squares()).toHaveLength(0);
});

it("asks only for the pictures that come into view", async () => {
  await open();
  showSquares();
  for (const picture of document.querySelectorAll(".leaflet-tile"))
    fireEvent.load(picture);
  const isNew = (e: Element) => e.hasAttribute("data-new");
  expect(squares().filter(isNew)).toHaveLength(0);

  moveLeft();
  await waitFor(() =>
    expect(says()).toBe(
      "3 new squares came into view, so the browser asked for 3 more.",
    ),
  );
  expect(squares().filter(isNew)).toHaveLength(3);
  expect(lines().slice(1).toSorted()).toEqual([
    "GET /16/35207/21491.png(pending)",
    "GET /16/35207/21492.png(pending)",
    "GET /16/35207/21493.png(pending)",
  ]);

  fireEvent.keyDown(document, { keyCode: 39 });
  await waitFor(() =>
    expect(says()).toBe(
      "No new square came into view, so the browser asked for nothing.",
    ),
  );
  expect(pictures()).toHaveLength(15);
});

it("keeps its sentence when the window gets another size", async () => {
  await open();
  const before = says();
  const width = vi.spyOn(Element.prototype, "clientWidth", "get");
  const resize = async (to: number) => {
    width.mockReturnValue(to);
    fireEvent(window, new Event("resize"));
    // Leaflet waits for 200 ms in which nothing changes.
    await act(() => new Promise((done) => setTimeout(done, 300)));
  };
  await resize(600);
  expect(says()).toBe(before);
  await resize(1200);
  expect(says()).toMatch(/^\d+ new squares came into view/);
});

it("shows what came back for a picture", async () => {
  await open();
  const last = () => lines().at(-1);
  const name = pictures().at(-1)!;
  const path = new URL(name).pathname;
  const picture = document.querySelector(`[src="${name}"]`)!;
  expect(last()).toBe(`GET ${path}(pending)`);
  fireEvent.load(picture);
  expect(last()).toBe(`GET ${path}loaded`);
  act(() => report([{ name, responseStatus: 200 }]));
  expect(last()).toBe(`GET ${path}200`);
  act(() => report([{ name: `${name}?other`, responseStatus: 0 }]));
  expect(last()).toBe(`GET ${path}200`);
});

it("says when a picture didn't come", async () => {
  await open();
  const name = pictures().at(-1)!;
  fireEvent.error(document.querySelector(`[src="${name}"]`)!);
  expect(lines().at(-1)).toMatch(/failed$/);
});

it("asks for other pictures at the next zoom level", async () => {
  await open();
  showSquares();
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  await waitFor(() => expect(says()).toMatch(/^Every zoom level has its own/));
  expect(pictures().every((picture) => picture.includes("/17/"))).toBe(true);
  expect(squares()).toHaveLength(pictures().length);
});

it("credits OpenStreetMap on the map", async () => {
  await open();
  expect(screen.getByRole("link", { name: "OpenStreetMap" })).toHaveProperty(
    "href",
    "https://www.openstreetmap.org/copyright",
  );
});
