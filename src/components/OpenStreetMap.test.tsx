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
  [...document.querySelectorAll(".osm-list > label")].map(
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
  // The sentence comes a moment after the pictures.
  await waitFor(() => expect(says()).toMatch(/Zoom or drag/));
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
    "Zoom or drag the map. Choose a request to find its tile.",
  );
});

it("puts a border around every picture, with its address", async () => {
  await open();
  expect(squares()).toHaveLength(1);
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
  expect(squares()).toHaveLength(1);
});

it("asks only for the pictures that come into view", async () => {
  await open();
  showSquares();
  for (const picture of document.querySelectorAll(".leaflet-tile"))
    fireEvent.load(picture);
  const isNew = (e: Element) => e.hasAttribute("data-new");
  expect(squares().filter(isNew)).toHaveLength(12);

  moveLeft();
  await waitFor(() =>
    expect(says()).toBe(
      "Leaflet requested the tiles that came into view along the edge.",
    ),
  );
  expect(squares().filter(isNew)).toHaveLength(3);
  expect(lines().toSorted()).toEqual([
    "GET /16/35207/21491.pngwaiting",
    "GET /16/35207/21492.pngwaiting",
    "GET /16/35207/21493.pngwaiting",
  ]);

  // A new tile can start loading before Leaflet accepts the next key.
  await waitFor(() =>
    expect(document.querySelector(".leaflet-pan-anim")).toBeNull(),
  );
  fireEvent.keyDown(document, { keyCode: 39 });
  await waitFor(() =>
    expect(says()).toBe(
      "Leaflet already has every tile in view. It asked for nothing new.",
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
  expect(says()).toMatch(/came into view along the edge/);
});

it("shows what came back for a picture", async () => {
  await open();
  const last = () => lines().at(-1);
  const name = pictures().at(-1)!;
  const path = new URL(name).pathname;
  const picture = document.querySelector(`[src="${name}"]`)!;
  expect(last()).toBe(`GET ${path}waiting`);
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
  await waitFor(() => expect(says()).toMatch(/^Each zoom level has its own/));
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

it("selects the actual picture behind each request", async () => {
  await open();
  const paths = pictures().map((url) => new URL(url).pathname.slice(1, -4));
  const radios = screen.getAllByRole("radio") as HTMLInputElement[];
  expect(radios.map((r) => r.value)).toEqual(paths);
  for (const radio of radios) {
    fireEvent.click(radio);
    expect(radio.checked).toBe(true);
    expect(
      screen.getByText(
        `${radios.indexOf(radio) + 1} of ${radios.length} requests`,
      ),
    ).toBeTruthy();
    expect(squares()).toHaveLength(1);
    expect(squares()[0]!.getAttribute("data-address")).toBe(radio.value);
  }
});

it("keeps the new zoom and requested addresses visible after loading", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  await waitFor(() => expect(screen.getByText("Zoom 16 → 17")).toBeTruthy());
  for (const tile of document.querySelectorAll(".leaflet-tile"))
    fireEvent.load(tile);
  expect(lines()).toHaveLength(pictures().length);
  expect(lines().every((v) => v?.startsWith("GET /17/"))).toBe(true);
  expect(squares()[0]!.getAttribute("data-address")).toMatch(/^17\//);
  expect(squares()[0]!.hasAttribute("data-new")).toBe(true);
});

it("removes old GETs when all tiles are reused", async () => {
  await open();
  moveLeft();
  await waitFor(() => expect(lines()).toHaveLength(3));
  // A new tile can start loading before Leaflet accepts the next key.
  await waitFor(() =>
    expect(document.querySelector(".leaflet-pan-anim")).toBeNull(),
  );
  fireEvent.keyDown(document, { keyCode: 39 });
  await waitFor(() => expect(screen.getByText("0 requests")).toBeTruthy());
  expect(lines().length).toBeGreaterThan(0);
  expect(
    lines().every((v) => v?.endsWith("reused") && !v.includes("GET")),
  ).toBe(true);
});
