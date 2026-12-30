# AGENTS.md

Guide for `wcygan.net`, a TanStack Start software blog with a quiet,
content-first editorial design.

## Essential commands

```bash
# Development
just dev              # Portless dev server at https://wcygan.localhost

# Quality and testing
bun run pre-commit  # Format, typecheck, and tests
bun run test        # Vitest unit tests
bun run build       # Production build and prerendering
bun run bench:film  # Is the home film slower to draw than at the last commit?
bun run bench:start # Does the built home page show its film later than at the last commit?
bun scripts/verify-reading-path.ts # Browser checks with the dev server running
bun scripts/audit-demo-copy.ts    # Review copy in article-imported demo code
```

`just dev` runs Vite through Portless. It uses `portless.json` and
`scripts/ensure-portless-proxy.sh` to provide a stable HTTPS `.localhost` URL. Use
the active worktree's assigned Portless URL when another checkout is already
using `wcygan.localhost`. When another program such as Tailscale Serve holds port
443, it falls back to `http://wcygan.localhost`.

## Technology stack

- TanStack Start and TanStack Router for React 19 SSR
- Bun for the runtime, package management, tasks, and tests
- Tailwind CSS 3 with the Typography plugin
- MDX through `@mdx-js/rollup`
- Shiki for build-time syntax highlighting with the Idle Toes theme
- Mermaid compiled to static SVG by `bun run render:diagrams`
- Nitro with the `bun` preset for prerendering

## Design direction and authority

Posts are drawn and set with **Pieces**, the system in `src/pieces`. Its
`README.md` says how to make a picture and how a post is put together. Every
published post uses it, for its drawings, controls, code and text.

The writing page is the visual reference for the rest of the shell: identity,
navigation, density, palette and restraint.

Use this order when design sources disagree:

1. The rendered pages and their computed styles.
2. `src/pieces` for posts, and `src/styles/app.css` for what every page shares.
3. This guide, which defines the durable direction and the validation bar.
4. `design.md` is a legacy cornflower-blue, 800px design document. Do not copy
   its palette, uppercase navigation, bordered header, bio banner, or layout
   values into new work. Reconcile or retire it in a dedicated future change.

When code and this guide disagree, inspect the rendered page and computed
styles. Fix an accidental regression; update this guide only when the design
change is intentional and accepted.

## Design principles

- **Quiet editorial hierarchy:** let typography, spacing, and alignment create
  structure. Avoid decorative chrome, banners, heavy borders, and gratuitous
  cards.
- **Content first:** every visual decision should improve reading, scanning, or
  navigation. The interface should recede behind the writing.
- **Warm neutrals:** the shared shell is nearly monochrome. Reserve strong color
  for focus, code, state, maps, and explanatory graphics.
- **One aligned column:** the name, navigation, section labels, prose, post
  titles, and media share the same left edge.
- **Compact but unhurried:** use deliberate whitespace between semantic groups,
  not large empty regions inside a group.
- **Accessible without hover:** keyboard, touch, reduced-motion, and narrow
  viewports are first-class states.

## Article writing

A post says one thing, in as few words as it takes. Its `idea` in the frontmatter
is that one thing, in one or two short sentences, and it is shown below the title.
A drawing replaces the paragraph that would describe it. Never invent
experience, numbers or opinions for the author, and link the source of a fact that
readers may want to check.

Use `$write` when drafting or revising article prose. For technical
explanations, write descriptively: concrete, accurate language and recognizable
terminology. First person, personal examples, and reasoned judgments remain
welcome. Apply the rules below to explanatory prose and section headings.
Preserve the genre of narrative posts and the existing rules for article titles
and UI labels.

- Name the concept, mechanism, or concrete tradeoff in a section heading. Prefer
  established terms that readers can recognize and search for. Plain phrases such
  as “Paying for faster reads” work when they describe an actual cost.
- Explain what the system does, how it works, and the conditions or costs that
  matter. Keep terminology consistent across the explanation and its examples.
- Use instructional headings when a section gives actual steps to perform a
  task. Avoid vague journey language in sections that explain a concept.
- Link technical definitions where a source helps readers verify the explanation
  or explore further. Prefer primary documentation for the version discussed and
  immutable commit permalinks for code references. Link the first substantive
  mention rather than every occurrence.

Examples for explanatory sections:

| Prefer                 | Replace              |
| ---------------------- | -------------------- |
| Table scans            | Start with a scan    |
| Index and page routing | Follow the tree      |
| Secondary indexes      | Index another column |

When a post has several sections, read its headings as a list before finishing.
Readers should be able to predict each section's subject without reading its body.

## Canonical color system

These are the accepted values of the shared shell. They are custom properties at
the top of `src/styles/app.css`. Pieces has the same ones, and its own colors for
drawings, in `src/pieces/tokens.ts`.

| Role             | Value     | Use                                             |
| ---------------- | --------- | ----------------------------------------------- |
| Page background  | `#fdfdfc` | Shared site canvas                              |
| Primary ink      | `#21201c` | Names, headings, titles, primary copy           |
| Muted ink        | `#63635e` | Role, descriptions, dates, secondary UI         |
| Subtle underline | `#bcbbb5` | Neutral link decoration and hover affordance    |
| Hairline         | `#e4e3de` | Quiet borders and dividers                      |
| Hover surface    | `#f5f4f4` | Homepage writing-row hover                      |
| Focus accent     | `#466eaa` | Visible keyboard focus; not general page chrome |

Rules:

- Do not reintroduce blue page titles, blue section headings, a blue bio banner,
  or a blue header divider.
- Editorial links inherit primary ink and use a subtle underline. Strengthen the
  underline on hover instead of changing to a saturated color.
- Muted text must remain readable; `#63635e` on `#fdfdfc` meets normal-text
  contrast.
- In drawings, orange is the one thing to follow and blue is the other, when there
  are two. The rest is black, white and warm gray, except the outline of a service, which
  has the color of what it is for, and a green check mark beside what has worked. Color
  never says anything alone. A red box, as in `/commit-log`, shows where to look now.
- Editorial raster images use a `1px` inset outline of `oklch(0 0 0 / 0.1)`.
  Transparent diagrams and artwork may opt out when an outline damages the
  image.

## Typography

### Font roles

| Role                  | Stack                                                           | Use                                                               |
| --------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| Homepage hero display | `TWK Lausanne Pan Preview`, `Helvetica Neue`, Arial, sans-serif | Full homepage identity line only                                  |
| Editorial sans        | `Inter`, `system-ui`, sans-serif                                | Article prose, titles, headings, metadata, captions, and controls |
| Monospace             | `Lilex`, `ui-monospace`, monospace                              | Code, terminals, SQL traces, and ASCII art                        |

Use local `.woff2` assets for Lilex. Keep `font-synthesis: none` so missing
weights fail visibly instead of producing fake bold or italic. Apply font
smoothing once at the document root.

Posts and the writing list use Inter with `"cv01"` and `"ss03"` enabled and
ligatures disabled. The full homepage hero is the
intentional Lausanne exception. Reset that feature policy at the Lilex boundary
so code and ASCII retain their own ligatures.

### Shared shell and homepage scale

| Element             | Size / line-height | Weight | Color       |
| ------------------- | ------------------ | ------ | ----------- |
| Site name           | `16px / 24px`      | `500`  | Primary ink |
| Site role           | `16px / 16px`      | `500`  | Muted ink   |
| Navigation          | `14px / 1.2`       | `500`  | Muted ink   |
| Section label       | `16px / 24px`      | `500`  | Primary ink |
| About copy          | `16px / 1.65`      | `400`  | Muted ink   |
| Writing title       | `16px / 24px`      | `400`  | Primary ink |
| Writing description | `16px / 24px`      | `400`  | Muted ink   |

### Posts

`src/pieces/pieces.css` owns the type and the spacing of a post, and nothing in
`app.css` changes them. The idea below the title is the only text larger than the
prose.

- Author the first heading in an MDX post as an `h2`; use `h3` only under an
  `h2`. Choose heading levels from document structure, never appearance.
- Use `text-wrap: balance` for headings and `text-wrap: pretty` for prose, where
  it improves the final line.

## Layout and spacing

The shared `.site-container` is `692px` wide including `24px` inline gutters,
which yields a `644px` reading column. This measure is canonical; do not restore
the legacy `800px` container.

| Context                    | Desktop     | Mobile (`<640px`) |
| -------------------------- | ----------- | ----------------- |
| Container padding          | `64px 24px` | `48px 24px`       |
| Header-to-content gap      | `48px`      | `48px`            |
| Navigation top gap         | `28px`      | `24px`            |
| Major homepage section gap | `48px`      | `48px`            |
| Writing-list gap           | `16px`      | `28px`            |

Favor the established spacing set: `4`, `8`, `12`, `16`, `20`, `24`, `28`, `48`,
and `64px`. Introduce a new value only when the component's geometry requires
it. Avoid stacking parent and child margins that create accidental double
spacing.

The homepage owns the only page `h1`; posts reserve `h1` for their title. There
is no `/posts` index: the writing list at `/writing` is the index. The IndieWeb
Webring footer closes every route. On the film at `/` it is in the menu.

## The film at `/`, and the homepage at `/writing`

The first page of the site is a film of an evening on Geneva Lake, drawn live,
with the name and five links on top of it. The page that used to be there, with
the full identity hero and the writing list, is now `/writing`. Everything that
this guide says about the homepage, its hero, its scale and its composition is
about `/writing`, which remains the visual reference for the pages people read.
That includes the `/` in the list of routes under "Visual validation matrix".

Load the repository's `$wcygan-home-film` skill before changing or debugging any
of this.

- `src/home/HomePage.tsx`, `home.css` and `home-menu.css` hold the name, the links
  and the menu. While the camera is high above the lake, the links lie in a row in
  the sky, and pointing at one holds the camera there. When it dives, they fold into
  the menu button at the top right. Hovering opens the menu until the pointer leaves,
  and a click keeps it open.
- `src/home/film/` is the film. Its README explains the parts, and the rules that
  keep its start quick. `bun scripts/film/stills.ts` makes its stills again, which
  every visible change to its first picture needs, and `bun scripts/film/starts.ts`
  the files that visits begin with. The measurements, photos and models behind its
  data are in another project, `baja-boat-236`.
- `src/home/icons/` draws the five moving icons with one small shader, after the
  film has started. `*.webp` are stills of their first moment, for the time before
  that, reduced motion, and browsers that can't draw them. `stills.avif` holds all
  five and is a part of the page's HTML.
- Starting fast matters most. `src/home/film/first.ts` writes scripts into the
  page's HTML that begin with the shaders and the data before any other code has
  arrived. For the same reason `/` loads neither `app.css` nor web fonts, and
  links between it and other pages load a new document. Compare the start before
  and after any change with `bun run bench:start`, and on a phone if possible:
  `/?time` shows how long each step took.
- The credit for OpenStreetMap is required. It is at the bottom left at first,
  and in the menu later.
- After a visual change, check the overview, the dive, and the menu with a mouse,
  the keyboard and touch. Under reduced motion there must be only a still with a
  Play button. `/?seed=7`, or any other number, always shows the same visit.

## Homepage hero and identity

`src/routes/__root.tsx` shows `IdentityCard` from
`src/components/IdentityCard.tsx` on the homepage, with `variant="full"`. No other
route has a header. `src/styles/app.css` owns the card's rules; do not create a
second header implementation.

Load the repository's `$wcygan-identity-models` skill before creating, editing,
reviewing, or debugging the homepage GitHub, LinkedIn, or Projects model links.
It owns the geometry, still-image, live-rendering, motion, dragging, and
rendered-verification contract for these models.

### Full homepage hero

The hero replaces the retired header and About section. It is a single expressive
card on the established `#fdfdfc` canvas, followed directly by Writing and the
IndieWeb footer. Keep the card as the homepage visual reference, while article
pages remain quiet and editorial.

- `AsciiWordmark` is a Canvas particle field. It creates its text points from
  `Will Cygan`, responds to pointer movement, redraws with `ResizeObserver`, and
  stops its nonessential animation off-screen or under reduced motion. Keep it
  decorative (`aria-hidden`) and preserve its readable, settled reduced-motion
  frame.
- The `h1` is one baseline-aligned three-column row: `Will /wɪl/ Cygan
/tsɪˈɡɑːn/ • Software Engineer`. Keep the phonetics interleaved with the name,
  the bullet and role in the same row, and the identity link accessible as
  `Will Cygan`. Its sizing uses card-relative `cqi` units so the full phrase
  remains visible inside the 644px reading column; preserve the mobile override.
- `IdentityLinks` renders Resume, Email, GitHub, LinkedIn, and Projects. The
  full card uses a five-column/two-row model grid; each model link is a centered
  media-plus-label stack, with its label in normal flow underneath and a 44px
  minimum touch target. Do not absolutely position labels over the media.
- GitHub, LinkedIn, and Projects are 3D models generated in
  `src/components/identity-models/` and drawn live on one shared Three.js canvas.
  Transparent stills in `public/identity-card/` show the same opening pose and
  stay visible until the first live frame is drawn. Re-render them with
  `bun scripts/render-identity-posters.ts` after any visual change.
- Dragging turns a model; clicking follows its link. Vertical touch drags still
  scroll the page.
- Draw only while the link grid is in view and the document is visible. Under
  reduced motion, data saving, or missing WebGL, show the stills instead. Hover
  and focus may enlarge a model slightly but must not move its label.

## Homepage composition

The homepage is intentionally simple:

1. Full identity hero
2. Writing section
3. IndieWeb Webring footer

Writing uses a semantic heading and `aria-labelledby`. Keep the copy direct and
concrete. The whole writing row is the link; title and description stack without
dates or additional metadata.

Writing-row rules:

- Desktop rows extend `12px` beyond the reading edge, use `12px` padding and a
  `6px` radius, and reveal only the subtle hover surface.
- Mobile rows have no vertical padding and use the larger `28px` list gap.
- Keep post titles unchanged unless a writing task explicitly changes them.
- Homepage descriptions are sentence-case fragments of at most **eight words**.
  They have **no terminal period**.
- Descriptions should add an angle rather than repeat the title. This
  frontmatter also feeds page metadata, so do not silently replace it with long
  SEO copy.

## Posts

Read `src/pieces/README.md` before writing a post or drawing for one. It has the
shapes, the rules and the parts of a post. What it means for this repository:

- **One order for every post:** the way back, title, date, idea, a photo if there
  is one, short text with its drawings, "Read more", and the way back again. The
  route `src/routes/$slug.tsx` adds everything around the text.
- **Drawings live beside the post** that needs them, in `src/posts/<slug>.tsx`.
  `src/posts/posts.test.tsx` draws each of them in all its states, wide and
  narrow. What any post could use belongs in `src/pieces`.
- **Pieces only.** Its flat and its tilted view are plain SVG. Don't bring a second
  look, a frame, a play button or a free camera into a post.
- **Show the real system, not a metaphor.** A visual has the system's own parts, names,
  data and states: tables, logs, code, terminals, timelines, and services with messages
  between them. `/change-data-capture` is the one to copy.
- **Draw a subject the way good articles on it do,** such as a ring of nodes for an
  election, a tree of pages for an index, or a sequence diagram for two-phase commit. Look
  at a few before you draw. Memory, drives and processors belong only where memory against
  disk is the lesson, as in `/commit-log`. The parts are in `src/pieces`: `server.tsx`,
  `systems.tsx`, `nodes.tsx` and `screen.tsx`.
- No post shows a 3D model now. `notes/post-models/README.md` says why.
- **A drawing gets a control only when the reader can ask "what if?".** Controls
  are outside the drawing, work without hover, and are at least `44x44px`. So are
  copy buttons.
- **The lesson is in the prose as well.** With reduced motion a drawing shows its
  last moment, which has to make sense alone.
- Tables and code may scroll inside their own container. The page itself must
  never scroll horizontally.
- The `← Writing` links are `44px` tall. They return to and focus the Writing
  section of `/writing`, while browser Back and Forward preserve reading positions.
- The list of contents is desktop-only. At `1180px` and wider it sits outside the
  reading column; verify that it never overlaps the post. Below that breakpoint,
  do not render an inline one or expose hidden controls.

The `$planet-scale-animation-design-system`, `$3d-modeling` and
`$wcygan-demo-migrations` skills are about older figures. Those figures are still in
`src/components` and `src/demos`, but no post shows them.

### Finding a drawing

The post route marks every rendered `<figure>` with `data-article-graphic`, a
`data-graphic-id`, its `data-graphic-kind`, and a `data-graphic-label` made from
its accessible text. Open a post with `?inspect=graphics` to outline and label
them, or query `[data-article-graphic]` from browser tooling. `Picture` writes
`data-graphic-frame` and `data-graphic-stage` itself. Put anything else that is a
graphic inside a semantic `<figure>`, so it is found as well.

## Code blocks

Shiki colors code while the site is built, with the Idle Toes theme in
`src/lib/syntax/idle-toes-theme.ts`. `pieces.css` owns everything around the
colors: the dark ground, the copy button, and the orange mark beside a line. To
mark lines, write their numbers after the language, as in `sql {3}`.

## Stylesheets

| File                           | What it styles                                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/styles/app.css`           | What every page shares, the homepage and its card, and what only one post has: the map, the hot dog and the list of software |
| `src/pieces/pieces.css`        | Posts: their text, code, drawings and controls                                                                               |
| `src/home/*.css`               | The film at `/`, which loads neither of the others: `home.css` for its first picture, `home-menu.css` for the rest           |
| `src/styles/draft-figures.css` | Nothing on the site. The rules of the older figures, for anyone who shows one again                                          |

- One canonical rule should own each shared primitive. Change it, instead of
  adding another one that overrides it.
- Prefer low specificity and a source order that is easy to reason about.
- What the server renders in a post needs its styles in `app.css` or `pieces.css`.
  A stylesheet that a post imports itself arrives after its text.
- Use the existing styling system. Do not introduce CSS Modules, CSS-in-JS, or
  inline style objects for shared editorial styling.
- Avoid `transition: all`; name the exact properties that move or fade.
- Use `will-change` only for observed transform, opacity, or filter stutter.
- Keep page-load motion quiet. Interactive transitions must remain
  interruptible, and reduced-motion users must retain the same information.

## Accessibility and responsive behavior

- Preserve semantic heading order and exactly one page `h1`.
- Keep `:focus-visible` obvious with a `2px` outline and `2px` offset.
- Do not rely on hover for content, controls, or state.
- Keep normal body text at least `16px` and maintain WCAG AA contrast.
- Use logical properties when introducing directional spacing or alignment.
- Ensure images and canvases scale within the reading column.
- Honor `prefers-reduced-motion` in every animated diagram and nonessential
  transition.
- Print may hide navigation, but it must preserve readable article content.

## Visual validation matrix

Rendered inspection is required for every visual or interaction change. A CSS
diff or passing test suite is not enough.

Check at least:

| Route                           | Purpose                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `/`                             | Full hero wordmark, inline identity row, 3D models, Writing rhythm, IndieWeb footer |
| `/talking-to-my-computer`       | Simple prose, one drawing, post ending                                              |
| `/the-big-database-at-work`     | Three systems at work, sources, and the desktop list of contents                    |
| `/n-plus-one-sql-query`         | A photo, a drawing that plays once, and code with marked lines                      |
| `/sharding-versus-partitioning` | A photo, and two designs side by side, one above the other on a phone               |
| `/change-data-capture`          | Two readers, the pause and catch-up, automatic updates, and reduced motion          |
| `/replication`                  | Two servers: every step, a read in the middle of a write, and reduced motion        |
| `/leader-election`              | A ring of nodes: the timers, both buttons, and reduced motion                       |
| `/street-maps`                  | Map containment and responsive height                                               |
| `/mermaid-diagrams`             | Static SVG rendering                                                                |
| `/ascii-animation`              | Monospace art and overflow                                                          |

For routine shell work, `/`, one simple post, and one rich post are the minimum.
Add the relevant specialized route whenever its primitive changes.

Verify at `1440x900` desktop and `390x844` mobile. Also cross the `1180px` TOC
breakpoint when article navigation changes. Confirm:

- no page-level horizontal overflow;
- shell width, gutters, and left-edge alignment;
- computed font family, size, weight, line-height, and color;
- heading and paragraph wrapping;
- keyboard focus, link, desktop TOC, copy, and drawing interactions;
- responsive images, tables, code, maps, SVG, Canvas, and ASCII; and
- reduced-motion behavior for animated content.

Run `bun run pre-commit` before considering a change complete. Run
`bun run build` when routes, MDX, static diagrams, or prerendering behavior
change. Stop only when source checks pass and the affected rendered states have
been inspected.
