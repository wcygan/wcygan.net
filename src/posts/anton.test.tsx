/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Tunnel } from "./anton";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: string) =>
  act(async () => void fireEvent.click(document.querySelector(control)!));
const drawing = () => document.querySelector("svg.pieces-wide")!;
const says = () => document.querySelector(".pieces-now")!.textContent;
/** Every line that is used, among them the ones from cloudflared up to Cloudflare. */
const lines = () => drawing().querySelectorAll(".wire:not([data-off])");

describe("the way into the basement", () => {
  beforeEach(() => void render(<Tunnel />));
  afterEach(cleanup);

  const works = () => {
    // Four connections, and the ways to Cloudflare, to Envoy and to echo.
    expect(lines()).toHaveLength(4 + 3);
    expect(drawing().textContent).toContain("4 connections");
    expect(drawing().textContent).toContain('"method": "GET"');
    expect(drawing().querySelectorAll(".check")).toHaveLength(1);
    expect(says()).toContain("a connection that was opened from the inside");
  };
  const fails = () => {
    // Only the ways to Cloudflare and to echo are left.
    expect(lines()).toHaveLength(2);
    expect(drawing().textContent).toContain("no connections");
    expect(drawing().textContent).toContain("Error 1033");
    expect(drawing().querySelectorAll(".check")).toHaveLength(0);
    expect(says()).toContain("no way into the basement");
  };

  it("opens with a request that came in over one of four connections", () => {
    works();
  });
  it("sends as many requests as the reader likes", async () => {
    await press("button");
    await press("button");
    works();
  });
  it("ends at Cloudflare without cloudflared, until it runs again", async () => {
    await press("input");
    fails();
    await press("button");
    fails();
    await press("input");
    works();
  });
});
