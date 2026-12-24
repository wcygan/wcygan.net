/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KafkaIndependentProcessingDemo } from "~/components/KafkaIndependentProcessingDemo";

// The mock reports what the real scene reports when it reaches `stopAt`.
vi.mock("~/demos/kafka-independent/Scene", async () => {
  const { useEffect } = await import("react");
  const { countsAt, phaseAt } = await import("~/demos/kafka-independent/model");
  return {
    default: ({
      onReady,
      onChange,
      stopAt,
    }: {
      onReady: () => void;
      onChange: (readout: unknown) => void;
      stopAt: number;
    }) => {
      useEffect(() => onReady(), [onReady]);
      useEffect(
        () => onChange({ ...countsAt(stopAt), phase: phaseAt(stopAt) }),
        [onChange, stopAt],
      );
      return null;
    },
  };
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe() {
        this.callback(
          [{ isIntersecting: true, intersectionRatio: 1 }] as never,
          this as never,
        );
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const cell = (row: string, column: number) =>
  screen.getByRole("rowheader", { name: row }).parentElement!.children[column]
    .textContent;

describe("KafkaIndependentProcessingDemo", () => {
  it("opens on the settled comparison under reduced motion and can step", async () => {
    render(<KafkaIndependentProcessingDemo />);
    await screen.findByRole("button", { name: "Replay" });
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Replay" })).toHaveProperty(
        "disabled",
        false,
      ),
    );
    expect(
      screen.getByText(
        "Direct: 3 of 10 orders failed. Kafka: 0 failed; lag peaked at 3, now 0.",
      ),
    ).toBeTruthy();
    expect([cell("direct call", 1), cell("direct call", 2)]).toEqual([
      "7",
      "3",
    ]);
    expect(screen.getByRole("button", { name: "Play" })).toHaveProperty(
      "disabled",
      true,
    );
    act(() => screen.getByRole("button", { name: "Replay" }).click());
    expect(
      screen.getByText(
        "Checkout sends each order down both paths. Analytics is online, so both deliver.",
      ),
    ).toBeTruthy();
    act(() => screen.getByRole("button", { name: "Step" }).click());
    expect(
      screen.getByText(
        "Analytics goes offline. Direct calls fail at the break; Kafka keeps storing orders, and lag grows.",
      ),
    ).toBeTruthy();
    expect(cell("direct call", 2)).toBe("0");
  });
});
