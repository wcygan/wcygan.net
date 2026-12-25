/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Tunnel } from "./anton";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: string) =>
  act(async () => void fireEvent.click(document.querySelector(control)!));
const drawing = () => document.querySelector("svg.pieces-wide")!;
const says = () => document.querySelector(".pieces-now")!.textContent;
/** The arrows from cloudflared up to Cloudflare. */
const connections = () => drawing().querySelectorAll('path[fill="#5aa9ff"]');

describe("the way into the basement", () => {
  beforeEach(() => void render(<Tunnel />));
  afterEach(cleanup);

  const works = () => {
    expect(connections()).toHaveLength(4);
    expect(drawing().textContent).toContain("4 connections");
    // Browser, Cloudflare, cloudflared, Envoy and echo: four steps between them.
    expect(drawing().querySelectorAll(".lit")).toHaveLength(4);
    expect(drawing().textContent).toContain('"method": "GET"');
    expect(says()).toContain("a connection that was opened from the inside");
  };
  const fails = () => {
    expect(connections()).toHaveLength(0);
    expect(drawing().textContent).toContain("0 connections");
    expect(drawing().querySelectorAll(".lit")).toHaveLength(1);
    expect(drawing().textContent).toContain("Error 1033");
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
