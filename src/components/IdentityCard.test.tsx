/**
 * @vitest-environment jsdom
 */

import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IdentityCard } from "./IdentityCard";

const { createIdentityScene } = vi.hoisted(() => ({
  createIdentityScene: vi.fn(),
}));
vi.mock("./identity-models/scene", () => ({ createIdentityScene }));

const POSTERS = [
  "/identity-card/github-model.webp",
  "/identity-card/linkedin-model.webp",
  "/identity-card/projects-model.webp",
];

function stubBrowser({ reducedMotion = false } = {}) {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private notify: IntersectionObserverCallback) {}
      observe() {
        this.notify(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reducedMotion,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const linksOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".identity-card__links")!;
const postersOf = (container: HTMLElement) =>
  [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));

describe("IdentityCard models", () => {
  const scene = { setActive: vi.fn(), dispose: vi.fn() };

  beforeEach(() => {
    createIdentityScene.mockReset().mockReturnValue(scene);
    scene.dispose.mockReset();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the stills until the live models have drawn", async () => {
    stubBrowser();
    const { container, unmount } = render(<IdentityCard variant="full" />);
    expect(postersOf(container)).toEqual(POSTERS);

    await waitFor(() => expect(createIdentityScene).toHaveBeenCalledOnce());
    expect(linksOf(container).dataset.live).toBe("false");
    act(() => createIdentityScene.mock.calls[0]![0].onReady());
    expect(linksOf(container).dataset.live).toBe("true");

    unmount();
    expect(scene.dispose).toHaveBeenCalledOnce();
  });

  it("returns to the stills when WebGL is lost", async () => {
    stubBrowser();
    const { container } = render(<IdentityCard variant="full" />);
    await waitFor(() => expect(createIdentityScene).toHaveBeenCalledOnce());
    act(() => createIdentityScene.mock.calls[0]![0].onReady());
    act(() => createIdentityScene.mock.calls[0]![0].onLost());
    expect(linksOf(container).dataset.live).toBe("false");
    expect(scene.dispose).toHaveBeenCalledOnce();
  });

  it("shows only the stills under reduced motion", async () => {
    stubBrowser({ reducedMotion: true });
    const { container } = render(<IdentityCard variant="full" />);
    await act(async () => {});
    expect(postersOf(container)).toEqual(POSTERS);
    expect(createIdentityScene).not.toHaveBeenCalled();
  });
});
