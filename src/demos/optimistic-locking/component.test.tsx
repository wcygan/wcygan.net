/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConnectionPoolExhaustionDemo } from "~/components/ConnectionPoolExhaustionDemo";
import { OptimisticLockingRaceDemo } from "~/components/OptimisticLockingRaceDemo";
import { POOL_LAST_STEP } from "~/demos/connection-pool-exhaustion/model";
import { RACE_LAST_STEP } from "./model";

// Playback itself is covered by temporal-2d; these check what readers see.
// jsdom has no layout, so both figures render their phone-width labels.
beforeEach(() => {
  class Observer {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: "Next step" }));
const texts = (container: HTMLElement) =>
  [...container.querySelectorAll("svg text")].map((text) => text.textContent);
const count = (container: HTMLElement, text: string) =>
  texts(container).filter((value) => value === text).length;

it("shows the lost receipt beside the version check that prevents it", () => {
  const { container } = render(<OptimisticLockingRaceDemo />);
  expect(container.querySelectorAll("[data-graphic-stage]")).toHaveLength(1);
  expect(count(container, "read version 7")).toBe(2);
  expect(count(container, "× RECEIPT LOST")).toBe(0);

  next();
  expect(count(container, "sent")).toBe(2);
  next();
  expect(count(container, "0 rows changed")).toBe(1);
  expect(count(container, "version = 7")).toBe(2);
  expect(count(container, "× RECEIPT LOST")).toBe(1);
  next();
  expect(count(container, "read version 8")).toBe(1);
  expect(count(container, "version = 8")).toBe(1);
  next();
  expect(count(container, "✓ BOTH SAVED")).toBe(1);
  expect(count(container, "× RECEIPT LOST")).toBe(1);
  expect(
    screen.getByRole("button", { name: "Next step" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.getByRole("img").textContent).toContain(
    "Without a version check, the receipt is pending and the plan is active. With a version check, the receipt is sent and the plan is active.",
  );
  expect(container.textContent).toContain(
    `${RACE_LAST_STEP} / ${RACE_LAST_STEP}`,
  );
});

it("fills the pool with scans until lookups time out", () => {
  const { container } = render(<ConnectionPoolExhaustionDemo />);
  expect(count(container, "Idle")).toBe(4);
  next();
  expect(count(container, "Lookup by ID")).toBe(1);
  next();
  expect(count(container, "Idle")).toBe(4);
  next();
  next();
  expect(count(container, "SELECT * FROM table;")).toBe(4);
  expect(count(container, "Waiting")).toBe(0);
  next();
  expect(count(container, "Waiting")).toBe(3);
  next();
  expect(count(container, "Timed out")).toBe(3);
  expect(container.textContent).toContain(
    `${POOL_LAST_STEP} / ${POOL_LAST_STEP}`,
  );
});
