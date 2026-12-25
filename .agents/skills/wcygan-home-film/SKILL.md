---
name: wcygan-home-film
description: Use when changing, reviewing or debugging the first page of wcygan.net, the live film of Geneva Lake with the name, five links and menu on top of it. Covers src/home, scripts/home-film-plugin.ts, how a visit starts and unfolds, adding or changing a link or moving icon, the camera, boats and labels, rebuilding the stills and data, a slow start, and what to check before publishing. For the older homepage at /writing and its identity models, use wcygan-identity-models instead.
---

# The film on the home page

`/` shows a live 3D film of an evening on Geneva Lake. The name, five links and
a menu lie on top of it. Three things matter most, in this order:

1. The first picture appears almost at once, above all on an iPhone.
2. The film moves smoothly.
3. The film stays the subject. The links step aside when the camera dives.

Read these too, because this skill does not repeat them:

- `src/home/film/README.md`: the parts of the film, how the whole lake fits, how a
  visit starts, the rules that keep it quick, how a picture is drawn, the whole
  screen of an iPhone, the two benchmarks, the stills and the data, tests and
  sources.
- `AGENTS.md`, "The film at `/`, and the homepage at `/writing`": how the page
  fits into the site.

## What happens during a visit

| Step | What the visitor sees                                                                            | What does it                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | The name, the links with their icons, and a blurred picture of the place where this visit begins | The first 14 kB of the HTML from the build. `choose` in `film/still.ts` runs inside it and picks one of 32 beginnings: 16 places all around the lake, each with two sets of boats |
| 2    | The picture becomes sharp                                                                        | `place` in `film/still.ts` lets the still of that beginning come up over the blurred picture, once it has arrived                                                                 |
| 3    | The same still                                                                                   | `film/first.ts` has already begun with the shaders, the workers and the data, and then runs `film/play.ts`. React is not there yet                                                |
| 4    | The still begins to move, with no jump                                                           | `film/scene/index.ts` draws its first picture in exactly the same place. Shadows, wind, wakes and glow then fade in                                                               |
| 5    | Nothing new, but the menu and the buttons now work                                               | React takes over the page. `film/BayView.tsx` finds the running film in `window.bayFilm`                                                                                          |
| 6    | The icons begin to move                                                                          | `useLiveIcons` in `HomePage.tsx` loads `icons/live.ts`, only after step 4                                                                                                         |
| 7    | After 5 to 6 seconds the camera dives to the boat                                                | `film/scene/director.ts`. `HomePage.tsx` passes `waits`, so pointing at a link, or reaching it with the keyboard, holds the camera                                                |
| 8    | The links fold into the menu button                                                              | The film calls `onAbove(false)`, and `place` in `HomePage.tsx` goes from `sky` to `folding` to `menu`                                                                             |
| 9    | The camera circles the boat, then keeps choosing shots                                           | `film/scene/director.ts`                                                                                                                                                          |

People who prefer less motion, save data or have a very slow connection get only
the still and a Play button (`calm` in `film/still.ts`).

If the graphics card is lost, the film starts again, up to three times. If the
film can't run at all, a message says so, and the links still work.

People can move the picture with a finger, the mouse or the keyboard. `drag`,
`hold` and `freeze` in `film/scene/director.ts` make that feel natural:

- The near side of the boat follows the finger, the picture glides on after a
  flick, and two fingers only zoom.
- The film stops steering while the picture is held and for 8 seconds after.
  Then it goes on from the side of the boat where the camera was left.
- `film/test/hand.test.ts` checks all of this as a finger on a phone would do it.

## Rules that are easy to break

- **Scripts in the HTML stand alone.** The build writes the source of some
  functions into the page: those in `film/first.ts`, `choose`, `place` and `calm`
  in `film/still.ts`, `early` in `film/load/early.ts`, and everything in
  `film/draw/kindle.ts` above `TOOLS`. They must not use anything from outside
  themselves. An import or a constant above them breaks only the built page.
- **The blurred picture, the still and the first live picture show the same view.**
  Each comes up slowly over the one before, so that nobody ever sees a cut. What the
  first shaders and the first picture leave out on purpose, such as shadows, wakes and
  glow, has to come up slowly afterwards. Make the stills again after any change to
  the rest, which makes the blurred ones too.
- **Everything that people see at first is in the first 14.6 kB** of the HTML, after
  compression, because a new connection brings no more at once.
- **What a visit begins with is worked out before.** The files `start-…` in
  `film/files/lake/` hold what the first picture shows and where all boats are. After
  a change to the openings, the data, the groups of boats, or the ways that boats and
  the camera take, run `bun scripts/film/starts.ts` and then the stills.
- **The order in which files arrive must not matter.** `?seed=7` shows the same visit
  on a quick line and on a slow one.
- **Every way of drawing with a shader is announced.** `film/draw/uses.ts` lists
  it, or Safari stops the film to prepare the shader again.
- **Nothing may ask the graphics card and wait.** `getError`, `readPixels` into an
  array and `getParameter` stop the page. `film/draw/edge.ts` shows how to ask
  without waiting.
- **Links between `/` and other pages load a new document.** The film needs the
  scripts in its HTML and doesn't load `app.css`. `beforeLoad` in
  `src/routes/index.tsx` takes care of links to `/`. Don't turn the links on it
  into router links.
- **Nothing new may come before the first picture**: no fonts, no `app.css`, and
  nothing more in the first 14.6 kB of the HTML, which already hold 13.5. Styles that
  only matter later belong in `home-menu.css` or `film/bay-tools.css`. The build
  doesn't check this. `bun run bench:start` shows it.
- **The hidden description of the film stays long.** Safari paints nothing before the
  page has more than 200 letters of text. `STORY` in `film/BayView.tsx` has them.
- **Nothing that the first picture needs has a low priority in Safari**, which holds
  back such requests while six others are on their way.
- **On an iPhone the film reaches behind Safari's bars.** Whatever sits at the
  bottom of the page adds `var(--under)`. Without `overflow: hidden` on `html`, a
  finger would scroll the page instead of turning the picture.
- **Every built file of the film has its own cache rule.**
  `scripts/home-film-plugin.ts` writes them to `_headers`. Cloudflare takes at
  most 100, and the build fails above that.
- **The map credit stays visible or one click away.** The license requires it.

## Common changes

### A link's address or label

Edit `src/home/links.ts`. GitHub and LinkedIn come from `src/lib/socials.ts`,
which other pages use too.

### How an icon moves

Edit `MOVES` in `src/home/icons/moves.ts`. If its position at `START` changes,
make the `.webp` stills again, or the icon jumps when it comes to life:

```bash
uv run --no-project --with playwright python \
  <baja-boat-236>/bay-view/scripts/icons/stills.py .
bun scripts/icon-stills.ts
```

The second command puts all of them into `stills.avif`, which is a part of the page's
HTML.

### Colors of an icon

Edit `MATERIALS` in `src/home/icons/shaders.ts`, then make the stills again as above. The
order must stay the same as in `bay-view/scripts/icons/pack.ts`.

### Another icon, or another shape

The models are packed in `icons/icons.bin`. Add the model in `pack.ts` in the
workshop, which needs Blender, and run:

```bash
cd <baja-boat-236>/bay-view
bun scripts/icons/pack.ts <this repository>/src/home/icons
```

The file differs a little each time, because the packing of the résumé varies by a
few triangles. That is harmless.

Then add it to `IconId` and `HOME_LINKS` in `links.ts`, `ORDER` in `live.ts`, and
`MOVES` and `START` in `moves.ts`. Make the stills last. Check that six links
still fit in the row on a phone.

### The camera, the boats, or their labels

| Change                                 | File in `src/home/film/`                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Length of the overview, dive and shots | `scene/director.ts`                                                                                |
| How dragging and pinching feel         | `drag`, `HOLD`, `AROUND` and `GLIDE` in `scene/director.ts`                                        |
| Where a visit can begin                | `openings.ts`, then `scripts/film/starts.ts` and `scripts/film/stills.ts`                          |
| The route of the Baja                  | `scene/voyage.ts`. How much room there is comes from the data                                      |
| Where the other boats go               | `scene/groups.ts` for which travel together, `scene/traffic.ts` for how they move                  |
| How the other boats look               | `scene/boats.ts` with `hull.ts` for hulls, `sail.ts` for sailboats, and `mailboat.ts`              |
| How people look, and what they do      | `scene/figure.ts` for their shape, `scene/people.ts` for clothes and movements                     |
| Soft shade inside boats                | `scene/nooks.ts`                                                                                   |
| Anchored boats, buoys and piers        | `scene/places.ts`, `scene/harbor.ts`, `scene/piers.ts`                                             |
| Names, facts and buttons               | `scene/subjects.ts` for boats, `scene/landmarks.ts` for places                                     |
| Sun and evening colors                 | `draw/sun.ts` and `draw/light.ts`. The long shadow of the shore is in the data and needs a rebuild |
| Water, waves, clouds and sky           | `draw/lake.ts`, with the wind and wakes in `draw/surface.ts`                                       |
| Land, houses, boats and people         | Their light in `draw/solid.ts`; the shapes of land and houses in `scene/ground.ts` and `houses.ts` |
| Trees                                  | Their shapes in `scene/crowns.ts`, their light in `draw/leaf.ts`                                   |
| Glow, contrast and sharpness           | `draw/finish.ts` and `draw/picture.ts`                                                             |
| How much detail each device gets       | `LEVELS` in `scene/index.ts` and `scene/pace.ts`                                                   |

Then follow every visit: `FILM=all bun run test src/home`.

## Stills and data

Make the stills again after any change that shows in the first live picture: the
openings, the light, the boats, the land, or a shader in `FIRST`. Otherwise the
picture jumps when the film begins.

```bash
bun scripts/film/stills.ts   # half a minute, needs Google Chrome
```

It draws them with the film itself, and the blurred ones and `public/home/share.jpg` too.

The measurements of the lake, the photos and the models of the boat and the icons are
in the separate `baja-boat-236` project. Its `docs/geneva-lake.md` tells how the lake
is made from public data. Without that project, the data here can be used but not
made again.

| To make again                      | Run here                                                        |
| ---------------------------------- | --------------------------------------------------------------- |
| The lake, its photo and the clouds | `bun scripts/film/bring-lake.ts <baja-boat-236>`                |
| The Baja                           | `bun scripts/film/pack-boat.ts <baja-boat-236>`                 |
| What each visit begins with        | `bun scripts/film/starts.ts`, always after one of the other two |

Make the stills last. The film's code here has gone far beyond the copy in that
project, so don't carry changes over from there.

## Check a change

Development does not show how fast the page starts, so also use the build:

```bash
bun run typecheck
bun run test src/home
bun run build
bun run preview-static   # http://127.0.0.1:4173/
```

`bun run build` may rewrite generated files in `public/` and `src/demos/` that
have nothing to do with the change. Leave those out of the commit.

Two benchmarks compare with the last commit. The film's README explains both.

- `bun run bench:start` says whether the page now starts later. It needs the build.
  Run it after a change to the HTML, the data, the shaders or the order of things, also
  with `--slower=5` and with `--connection=cable --shape=desk`.
- `bun run bench:film` says in about 15 seconds whether a picture now takes longer to
  draw. Run it after a change to anything that is drawn, also with `--shape=phone`.

Two addresses help:

- `/?time` lists when each step of the start was done, on a phone too. Below that
  it shows frame time, late frames, quality and resolution while the film runs;
  "How the film runs" in the film's README explains them. For the start, a first
  visit with new shaders is the one that counts, because browsers keep finished
  shaders.
- `/?seed=7`, or any other number, repeats a visit. 0 to 31 each pick one of the
  beginnings, so all stills can be checked one after the other.

In a browser, look at:

- The start: the blurred picture turns into the still and the still into the film,
  without a jump, on a slow connection too.
- The overview: point at a link, and the camera waits.
- The dive: the links fold into the button.
- The menu: hovering opens it, leaving closes it, a click keeps it open. Escape
  and a click elsewhere close it. On a phone, a tap opens and closes it.
- The keyboard, reduced motion, and windows that are narrow or very low.
- Safari as well as Chrome, and a real iPhone for speed. A fast computer hides a
  slow start. The iPhone simulator shows the layout behind Safari's bars correctly,
  but it can't compare depths, so everything near the camera lies in shadow there.

Merging to `main` publishes the site.

## When something is wrong

| Problem                                         | Look at                                                                                                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The film stutters or looks soft                 | The readings of `/?time`, then `bun run bench:film` and `film/scene/pace.ts`                                                                                                |
| A slow start                                    | `/?time` on a phone and `bun run bench:start`, then "Keeping the start quick" in the film's README. The cause is usually the shaders, or something new that asks for a file |
| The picture jumps when the film begins          | Old stills or old `start-…` files, or a change in the opening. Make both again                                                                                              |
| A blank or empty page at first                  | What comes before the blurred picture in the HTML has grown, or a script there fails                                                                                        |
| Something pops up a moment after the start      | It comes with a late shader and needs to fade in. See `DARKENS` and `STIRS` in `film/draw/painter.ts`                                                                       |
| A short stop in the middle of the film          | A shader is used in a way that `film/draw/uses.ts` doesn't list                                                                                                             |
| Edges at the top or bottom of an iPhone         | `--under` and `.home-sky` in `home.css`, and `film/draw/edge.ts`                                                                                                            |
| An icon jumps when it begins to move            | Old stills in `src/home/icons/`: the `.webp` files, or `stills.avif` made from them                                                                                         |
| It works in development but not in the build    | A script in the HTML uses something from outside itself. See "Rules that are easy to break"                                                                                 |
| The film's data is "not found" in development   | `configureServer` in `scripts/home-film-plugin.ts`                                                                                                                          |
| The build says "is in no file"                  | A file named at the top of `scripts/home-film-plugin.ts` was moved or renamed                                                                                               |
| A block of the shore never comes, or comes late | `scene/blocks.ts`, and `load/` for a file that failed                                                                                                                       |
| Boats stay away, or meet in the wrong place     | `gather` in `scene/traffic.ts`, and the groups in `scene/groups.ts`                                                                                                         |
| Wrong colors only in Safari                     | Pictures for the film must have no transparency, and go to the graphics card as plain bytes                                                                                 |
