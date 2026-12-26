import { afterEach, expect, test, vi } from "vitest";
import { FrameBudget } from "../draw/budget";

function sample() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("window", globalThis);
  const gl = {
    SIGNALED: 1,
    fenceSync: vi.fn(() => ({})),
    flush: vi.fn(),
    getSyncParameter: vi.fn(() => 1),
    deleteSync: vi.fn(),
  };
  return {
    gl,
    budget: new FrameBudget(gl as unknown as WebGL2RenderingContext),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("only a slow spell checks the GPU, and the answer arrives on a later frame", () => {
  const { gl, budget } = sample();
  budget.begin();
  vi.advanceTimersByTime(20);
  budget.begin();
  expect(gl.fenceSync).not.toHaveBeenCalled();
  vi.advanceTimersByTime(5);
  expect(budget.fits(16)).toBeUndefined();
  expect(gl.getSyncParameter).not.toHaveBeenCalled();
  vi.advanceTimersByTime(8);
  expect(gl.deleteSync).toHaveBeenCalledOnce();
  budget.begin();
  expect(budget.fits(16)).toBe(true);
  expect(gl.fenceSync).toHaveBeenCalledOnce();
});

test("a single busy frame gets a second chance", () => {
  const { gl, budget } = sample();
  gl.getSyncParameter.mockReturnValue(0);
  for (let i = 0; i < 2; i++) {
    budget.begin();
    expect(budget.fits(16)).toBeUndefined();
    vi.advanceTimersByTime(20);
  }
  budget.begin();
  expect(budget.fits(16)).toBe(false);
  expect(gl.deleteSync).toHaveBeenCalledTimes(2);
});

test("resizing or going to sleep discards a pending check", () => {
  const { gl, budget } = sample();
  budget.begin();
  budget.fits(16);
  budget.reset();
  vi.advanceTimersByTime(100);
  expect(gl.deleteSync).toHaveBeenCalledOnce();
  expect(gl.getSyncParameter).not.toHaveBeenCalled();
  budget.begin();
  expect(budget.fits(16)).toBeUndefined();
  budget.reset();
});

test("the check leaves time for WebKit to deliver a timer at 120 Hz", () => {
  const { gl, budget } = sample();
  const turn = 1000 / 120;
  budget.begin();
  vi.advanceTimersByTime(1);
  budget.fits(turn);
  vi.advanceTimersByTime(4);
  expect(gl.getSyncParameter).toHaveBeenCalledOnce();
  budget.begin();
  expect(budget.fits(turn)).toBe(true);
});
