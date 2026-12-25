/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../controls";
import { Machine, Model, type ModelScene } from "./index";
import type { LiveModel } from "./live";
import { eye, LENS, project } from "./view";

/** A door that takes a second to open. */
class Door extends Machine<{ open: boolean }> {
  far = 0;
  goal = 0;
  protected greet() {
    this.push();
  }
  push() {
    this.goal = 1 - this.goal;
    this.begin();
  }
  protected read() {
    return { open: this.far === 1 };
  }
  protected move(seconds: number) {
    this.far += Math.sign(this.goal - this.far) * seconds;
    if (Math.abs(this.goal - this.far) < 1e-6) this.far = this.goal;
    return this.far !== this.goal;
  }
}

describe("a machine", () => {
  it("tells what a reader can see, only when that changes", () => {
    const door = new Door();
    const told = vi.fn();
    const stop = door.subscribe(told);
    expect(door.now()).toEqual({ open: false });
    door.push();
    expect(door.step(0.5)).toBe(true);
    expect(told).not.toHaveBeenCalled();
    expect(door.step(0.5)).toBe(false);
    expect(told).toHaveBeenCalledTimes(1);
    expect(door.now()).toEqual({ open: true });
    expect(door.now()).toBe(door.now());
    stop();
    door.push();
    door.settle();
    expect(door.now()).toEqual({ open: false });
    expect(told).toHaveBeenCalledTimes(1);
  });
  it("doesn't greet a reader who used it already", () => {
    const [fresh, used] = [new Door(), new Door()];
    fresh.arrive();
    expect(fresh.goal).toBe(1);
    used.push();
    used.arrive();
    expect(used.goal).toBe(1);
  });
});

const view = {
  turn: -16,
  lean: 17,
  at: [-20, 80, 10],
  across: 330,
} as const;

describe("a view", () => {
  it("puts names where the camera sees them", () => {
    for (const aspect of [644 / 420, 1, 2.2]) {
      const camera = new PerspectiveCamera(LENS, aspect, 200, 6000);
      camera.position.set(...eye(view, aspect));
      camera.lookAt(...view.at);
      camera.updateMatrixWorld();
      for (const point of [
        [0, 0, 0],
        [-120, 170, -30],
        [110, 20, 60],
      ] as const) {
        const seen = new Vector3(...point).project(camera);
        const [x, y] = project(view, aspect, point);
        expect(x).toBeCloseTo((seen.x + 1) / 2, 6);
        expect(y).toBeCloseTo((1 - seen.y) / 2, 6);
      }
    }
  });
});

const live = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("./live", () => live);

const scene: ModelScene<Door> = {
  label: "A door.",
  says: ({ open }) => (open ? "It is open." : "It is closed."),
  url: "door.model.bin",
  size: [644, 420],
  view,
  names: [{ text: "handle", at: [20, 80, 0] }],
  press: {},
  set: () => () => {},
};
function show(door: Door) {
  const { container } = render(
    <Model machine={door} scene={scene} still="door.still.webp">
      {({ open }) => (
        <Button onClick={() => door.push()}>{open ? "Close" : "Open"}</Button>
      )}
    </Model>,
  );
  const get = (selector: string) => container.querySelector(selector);
  return {
    state: () => get("figure")!.getAttribute("data-model"),
    says: () => get(".pieces-now")?.textContent,
    button: () => get("button"),
    get,
  };
}
/** Stands in for the browser. `see` says how much of the figure is in view. */
function browser({ less = false } = {}) {
  type Tell = (entries: object[]) => void;
  const watching = new Set<{ tell: Tell }>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(readonly tell: Tell) {}
      observe() {
        watching.add(this);
      }
      disconnect() {
        watching.delete(this);
      }
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: less,
    addEventListener() {},
    removeEventListener() {},
  }));
  const see = (part: number) =>
    act(async () => {
      const entry = { isIntersecting: part > 0, intersectionRatio: part };
      for (const { tell } of [...watching]) tell([entry]);
      await vi.dynamicImportSettled();
    });
  return { see };
}

describe("a model on a page", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    live.open.mockReset();
  });
  const works = () => {
    const model: LiveModel = { show: vi.fn(), calm: vi.fn(), dispose: vi.fn() };
    live.open.mockImplementation(async ({ onReady }) => {
      onReady();
      return model;
    });
    return model;
  };

  it("shows a picture until the reader comes near, and then the model", async () => {
    const model = works();
    const { see } = browser();
    const door = new Door();
    const page = show(door);
    expect(page.state()).toBe("still");
    expect(page.get("img")!.getAttribute("src")).toBe("door.still.webp");
    expect(page.get("[role=img]")!.getAttribute("aria-label")).toBe("A door.");
    expect(page.says()).toBe("It is closed.");
    expect(live.open).not.toHaveBeenCalled();

    await see(0.1);
    expect(page.state()).toBe("live");
    // Its controls work now, but it moves by itself only when most is in view.
    expect(model.show).toHaveBeenLastCalledWith(true);
    expect(door.goal).toBe(0);
    await see(0.8);
    expect(door.goal).toBe(1);
    act(() => door.settle());
    expect(page.says()).toBe("It is open.");
    fireEvent.click(page.button()!);
    act(() => door.settle());
    expect(page.says()).toBe("It is closed.");
    // It greets a reader once, and rests while nobody can see it.
    await see(0);
    expect(model.show).toHaveBeenLastCalledWith(false);
    await see(0.8);
    expect(door.goal).toBe(0);
    cleanup();
    expect(model.dispose).toHaveBeenCalled();
  });
  it("does nothing by itself for a reader who wants less movement", async () => {
    const model = works();
    const { see } = browser({ less: true });
    const door = new Door();
    show(door);
    await see(0.8);
    expect(model.calm).toHaveBeenLastCalledWith(true);
    expect(door.goal).toBe(0);
  });
  it("starts again when the browser takes the graphics away", async () => {
    const model = works();
    const { see } = browser();
    const door = new Door();
    const page = show(door);
    await see(0.8);
    act(() => door.settle());
    const before = page.get("canvas");
    const { onLost } = live.open.mock.lastCall![0];
    act(() => onLost());
    expect(page.state()).toBe("still");
    expect(model.dispose).toHaveBeenCalledTimes(1);
    expect(page.get("canvas")).not.toBe(before);
    await see(0.8);
    expect(page.state()).toBe("live");
    // The reader's machine is as it was.
    expect(page.says()).toBe("It is open.");
    // After a few times it stays a picture.
    for (let i = 0; i < 3; i += 1) {
      act(() => live.open.mock.lastCall![0].onLost());
      await see(0.8);
    }
    expect(page.state()).toBe("never");
  });
  it("stays a picture, without controls, where it can't run", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    live.open.mockRejectedValue(new Error("No WebGL"));
    const { see } = browser();
    const failed = show(new Door());
    await see(0.8);
    expect(failed.state()).toBe("never");
    expect(failed.get("img")).not.toBeNull();
    expect(failed.button()).toBeNull();
    expect(failed.says()).toBeUndefined();
    cleanup();

    vi.unstubAllGlobals();
    expect(show(new Door()).state()).toBe("never");
  });
});
