---
name: wcygan-identity-models
description: Use when creating, editing, reviewing, or debugging the 3D GitHub, LinkedIn, and Projects model links in the wcygan.net homepage IdentityCard. Covers their code-generated geometry, live WebGL rendering, matching still images, idle motion, drag-to-turn, reduced motion, and desktop/mobile visual verification.
---

# wcygan.net Identity Models

The homepage GitHub, LinkedIn, and Projects links are real 3D models. Their
geometry is generated in code and drawn live with Three.js over still images
that show exactly the same pose.

Success means:

- each model is recognizable at a glance, and logos read correctly from both
  sides (never mirrored);
- the change from still to live is invisible;
- the three models share one optical row above aligned labels;
- a click follows the link, while a drag only turns the model; and
- the stills carry the row when WebGL, motion, or data is limited.

## Where things live

| File                                         | Owns                                                               |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `src/components/identity-models/geometry.ts` | Outline sweeps, rounded walls, flat caps, and SVG path parsing     |
| `src/components/identity-models/models.ts`   | The three models: logo paths, die faces, dimensions, and colors    |
| `src/components/identity-models/motion.ts`   | Resting poses and idle motion; time zero is the still image's pose |
| `src/components/identity-models/scene.ts`    | Studio lighting, finishes, shadows, rendering, and dragging        |
| `src/components/IdentityCard.tsx`            | Links, stills, lazy loading, and when live rendering is allowed    |
| `src/styles/app.css` (`.identity-card__*`)   | Size and position of the row, stills, and canvas                   |
| `scripts/render-identity-posters.ts`         | Renders `public/identity-card/*-model.webp` from the live scene    |

The compact article identity stays text-only. Do not add models to it.

## Rules

- **Re-render the stills after any visual change** to geometry, materials,
  lighting, camera, or resting pose. With the dev server running:

  ```bash
  bun scripts/render-identity-posters.ts            # the served stills
  bun scripts/render-identity-posters.ts --seconds 4 --output /tmp/models
  ```

  The second form previews a later moment without touching the served files.

- **CSS owns layout.** `.identity-card__model-media` is the visible footprint;
  `.identity-card__model-view` is the larger square that both the still and the
  scene draw into. If its `inset: -35%` changes, change `VIEW_HALF` in
  `scene.ts` to match (1 + 2 × 0.35 = 1.7).
- **One canvas, three views.** Browsers limit WebGL contexts. Do not give each
  model its own canvas.
- **Hide the still only after the first live frame is drawn** (`onReady`).
- **Keep logo artwork on both sides**, by building each half with `BOTH_SIDES`.
  A shape cut straight through reads backwards from behind.
- **Keep the die's six colors and symbols**: coral four, blue bars, yellow plus,
  green diamond, pink star, and violet six.
- **Keep every face on one plane.** Fit colors edge to edge; nothing is carved
  in or raised. `models.test.ts` checks it.
- **Logos linger on each face** and pass quickly through the thin edge. The die
  turns at constant speed on a path that shows every face; a test checks it.
- Do not return to video loops. They mirrored the logos, needed separate Safari
  files for transparency, and weighed far more than the code.
- `shadows.ts` patches Three.js's shadow shader, because its built-in soft
  shadows turn solid gray where depth-comparing lookups are unsupported. After
  upgrading Three.js, recheck shadows on a production build and in the iOS
  Simulator, which shows that failure.

## Verify

Check `/` at `1440×900` and `390×844`, at the first frame and several later
moments:

- no jump between still and live, no clipped shadow, no gaps at seams;
- media boxes and label tops align across the row within `1px`;
- a drag turns a model without navigating, a click still opens the link, and a
  vertical swipe on touch still scrolls the page;
- keyboard focus is visible;
- `prefers-reduced-motion: reduce` shows only the stills and loads no scene; and
- there is no horizontal overflow and no console error.

Check Safari as well as Chromium, then run `bun run pre-commit` and
`bun run build`.
