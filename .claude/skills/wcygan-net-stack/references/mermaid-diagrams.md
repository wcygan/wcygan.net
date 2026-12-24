# Mermaid Diagram Pipeline

## Overview

Mermaid diagrams are compiled to static SVG at build time. There is no runtime
React component and no client-side `mermaid` bundle. Diagram source lives in
`.mmd` files, a script renders them to SVGs under `public/`, and posts embed the
result as a plain `<img>`.

## Pipeline

```
src/diagrams/<post-slug>/<name>.mmd   — Mermaid source (plain text)
src/diagrams/<post-slug>/<name>.css   — optional sidecar, inlined as <style> in the SVG
        │  deno task render:diagrams  (scripts/render-diagrams.mjs)
        ▼
public/<post-slug>/<name>.svg         — committed static SVG, no JS
        │  embedded via <img> in the .mdx post
        ▼
rendered page                         — plain image, no client-side mermaid
```

1. Author the diagram in `src/diagrams/<post-slug>/<name>.mmd`. Include
   `accTitle` and `accDescr` lines for accessibility.
2. Optionally add a sibling `<name>.css` for charts that need custom colors; it
   is inlined into the SVG as a `<style>` so the image stays self-contained when
   loaded via `<img>`.
3. Run `deno task render:diagrams` (script: `scripts/render-diagrams.mjs`). It
   walks `src/diagrams`, compiles every `.mmd` to `public/<post-slug>/<name>.svg`,
   and prints each output's `width` and `height`.
4. Embed the SVG in the post (see below) using the printed dimensions.

The render step also runs during `deno task build`. It is best-effort: it needs
a local Chrome/Chromium to render, and when none is found (for example in the
Cloudflare build container) it logs and exits 0, so the build falls back to the
committed SVGs. Pass `--force` to re-render everything regardless of mtime.

## Usage in MDX Posts

Draw with Pieces first (`src/pieces/README.md`). Only the post about Mermaid itself
shows Mermaid diagrams.

```mdx
<figure className="pieces-drawn">
  <img
    src="/post-slug/name.svg"
    alt="One or two sentences that say what the diagram shows."
    width={400}
    height={300}
  />
</figure>
```

The `width` and `height` are the values the render script prints. `.pieces-drawn`
leaves the picture as large as it is, and never wider than the column.

## Theme Configuration

`scripts/render-diagrams.mjs` is the sole owner of the diagram theme. It uses
`theme: 'base'` with `themeVariables` that it reads from `src/pieces/tokens.ts`,
so the diagrams have the colors, the border and the shadow of Pieces. A change to
those tokens needs `bun run render:diagrams --force`.

`htmlLabels` is `false`, so labels render as SVG `<text>` that measures correctly
at build time.

## Per-diagram CSS Override

When the base theme is not enough, add a sibling `.css` next to the `.mmd`. It
targets Mermaid's internal SVG classes and is inlined verbatim. No diagram needs
one now.

## Supported Diagram Types

flowchart, sequence, state, gitGraph, erDiagram, pie, quadrant, and others. See
the examples under `src/diagrams/mermaid-diagrams/` and the rendered post.

## CSS

`.pieces-drawn` in `src/pieces/pieces.css` is all the styling a diagram has on the
page.

## Key Files

- `src/diagrams/<post-slug>/<name>.mmd` — diagram source
- `src/diagrams/<post-slug>/<name>.css` — optional inlined style sidecar
- `scripts/render-diagrams.mjs` — renderer (owns theme + config)
- `public/<post-slug>/<name>.svg` — committed output, embedded via `<img>`
- `src/pieces/pieces.css` — `.pieces-drawn`
- `src/posts/mermaid-diagrams.mdx` — blog post demonstrating the embed markup
