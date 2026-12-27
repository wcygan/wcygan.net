/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Regions } from "./multi-region-data";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const choose = (label: string) =>
  act(async () => {
    const option = [...document.querySelectorAll("label")].find(
      ({ textContent }) => textContent === label,
    )!;
    fireEvent.click(option.querySelector("input")!);
  });
const all = (selector: string) => [
  ...document.querySelectorAll<SVGElement>(`svg.pieces-wide ${selector}`),
];
const replies = (user: string) =>
  all(`[data-user=${user}] .typed[data-answer]`).map((t) =>
    t.textContent?.replace(/\s+/g, " "),
  );
const server = (code: string) => all(`[data-region=${code}]`)[0]!.dataset;
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("three people on one account", () => {
  beforeEach(() => void render(<Regions />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps the replies as received even after the slower replica catches up", () => {
    expect(replies("newYork")).toEqual(["Virginia v19"]);
    expect(replies("seattle")).toEqual(["Texas v19", "Virginia v19"]);
    expect(replies("denver")).toEqual(["Oregon v18", "Virginia v19"]);
    expect(server("VA").status).toBe("owner");
    expect(server("OR").version).toBe("19");
    expect(all(".check")).toHaveLength(4);
    expect(says()).toContain("Oregon caught up later");
  });
  it("compares the nearest replica with the owner", async () => {
    await choose("Nearest first");
    expect(replies("seattle")).toEqual(["Oregon v18", "Virginia v19"]);
    expect(replies("denver")).toEqual(["Texas v19", "Virginia v19"]);
    expect(says()).toContain("Seattle got 18");
  });
  it("moves the entire account to Texas, the only up-to-date replica", async () => {
    await choose("Virginia is down");
    for (const who of ["seattle", "denver", "newYork"])
      expect(replies(who).at(-1)).toBe("Texas v19");
    expect(server("VA").status).toBe("down");
    expect(server("TX").status).toBe("owner");
    expect(server("OR")).toMatchObject({ status: "1 behind", version: "18" });
    expect(all(".wire[data-off]")).toHaveLength(2);
    expect(says()).toContain("All three");
  });
  it("can draw either replica first without losing the comparison", async () => {
    const draw = vi.spyOn(Math, "random").mockReturnValue(0.3);
    await choose("Nearest first");
    await choose("Random first");
    expect(replies("seattle")[0]).toBe("Oregon v18");
    draw.mockReturnValue(0.9);
    await choose("Virginia is down");
    await choose("Random first");
    expect(replies("seattle")[0]).toBe("Texas v19");
    expect(server("VA").status).toBe("owner");
  });
  it("answers the writer before replication and repeats the reads while the slower copy is in flight", async () => {
    const advance = motionClock();
    await choose("Nearest first");
    await advance(2800);
    expect(replies("newYork")).toEqual(["Virginia v19"]);
    expect(server("VA").version).toBe("19");
    expect(server("TX").version).toBe("18");
    expect(server("OR").version).toBe("18");
    expect(all(".event[data-second]")).toHaveLength(2);
    await advance(5100);
    expect(replies("seattle")).toEqual(["Oregon v18"]);
    expect(replies("denver")).toEqual(["Texas v19"]);
    expect(all(".event[data-second]")).toHaveLength(1);
    await advance(5800);
    expect(replies("seattle")).toEqual(["Oregon v18", "Virginia v19"]);
    expect(server("OR").version).toBe("18");
    await advance(2000);
    expect(server("OR").version).toBe("19");
    expect(all(".event")).toHaveLength(0);
  });
});
