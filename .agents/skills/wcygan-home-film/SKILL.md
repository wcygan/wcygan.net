---
name: wcygan-home-film
description: Use when changing, reviewing or debugging the first page of wcygan.net, the live film of Williams Bay with the name, five links and menu on top of it. Covers src/home, scripts/home-film-plugin.ts, how a visit starts and unfolds, adding or changing a link or moving icon, the camera, boats and labels, rebuilding the stills and data, a slow start, and what to check before publishing. For the older homepage at /writing and its identity models, use wcygan-identity-models instead.
---

# The film on the home page

`/` shows a live 3D film of an evening on Williams Bay. The name, five links and
a menu lie on top of it. Three things matter most, in this order:

1. The first picture appears almost at once, above all on an iPhone.
2. The film moves smoothly.
3. The film stays the subject. The links step aside when the camera dives.

Read these too, because this skill does not repeat them:

- `src/home/film/README.md`: the parts of the film, the rules that keep its start
  quick, its tests and its sources.
- `AGENTS.md`, "The film at `/`, and the homepage at `/writing`": how the page
  fits into the site.

## What happens during a visit

| Step | What the visitor sees                                  | What does it                                                                                                                                        |
| ---- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Sky colors, the name, the links with still icons       | The HTML from the build, with `home.css` and `bay-view.css` inside                                                                                  |
| 2    | A still picture of the bay                             | `begin` in `film/still.ts` runs inside the HTML and picks one of 32 beginnings: 16 places all around the bay, each with two sets of boats           |
| 3    | The same still                                         | `film/first.ts` has already begun with the shaders, the workers and the data. Then React takes over the page, and `film/BayView.tsx` picks these up |
| 4    | The still begins to move, with no jump                 | `film/scene/index.ts` draws its first picture in exactly the same place                                                                             |
| 5    | The icons begin to move                                | `useLiveIcons` in `HomePage.tsx` loads `icons/live.ts`, only after step 4                                                                           |
| 6    | After 5 to 6 seconds the camera dives to the boat      | `film/scene/director.ts`. `HomePage.tsx` passes `waits`, so pointing at a link, or reaching it with the keyboard, holds the camera                  |
| 7    | The links fold into the menu button                    | The film calls `onAbove(false)`, and `place` in `HomePage.tsx` goes from `sky` to `folding` to `menu`                                               |
| 8    | The camera circles the boat, then keeps choosing shots | `film/scene/director.ts`                                                                                                                            |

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
  functions into the page: those in `film/first.ts`, `begin` and `calm` in
  `film/still.ts`, `openCard` and `kindle` in `film/draw/kindle.ts`, and `early`
  in `film/load/early.ts`. They must not use anything from outside themselves.
  An import or a constant above them breaks only the built page.
- **Links between `/` and other pages load a new document.** The film needs the
  scripts in its HTML and doesn't load `app.css`. `beforeLoad` in
  `src/routes/index.tsx` takes care of links to `/`. Don't turn the links on it
  into router links.
- **Nothing new may come before the first picture**: no fonts, no `app.css`, no
  larger HTML without need.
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
```

### Colors of an icon

Edit `MATERIALS` in `src/home/icons/shaders.ts`, then make the stills again. The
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

| Change                                 | File in `src/home/film/`                                                    |
| -------------------------------------- | --------------------------------------------------------------------------- |
| Length of the overview, dive and shots | `scene/director.ts`                                                         |
| How dragging and pinching feel         | `drag`, `HOLD`, `AROUND` and `GLIDE` in `scene/director.ts`                 |
| Where a visit can begin                | `openings.ts`                                                               |
| The route of the Baja                  | `scene/voyage.ts`                                                           |
| Other boats                            | `scene/traffic.ts`                                                          |
| Anchored boats, buoys and piers        | `scene/places.ts`                                                           |
| Names, facts and buttons               | `scene/subjects.ts`                                                         |
| Sun and evening colors                 | `draw/light.ts`. The shadows on the land are in the data and need a rebuild |

Then follow every visit: `FILM=all bun run test src/home`.

## The workshop: data and stills

The land, the boat, the clouds, the stills and the icon models are made in
`bay-view/` of the separate `baja-boat-236` project. This repository holds only
the results, so without that project they can be used but not made again.

| To make again                          | Run in `baja-boat-236`                                 | Copy here                                   |
| -------------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| The stills                             | `just bay-view-stills` (needs Google Chrome)           | `src/stills/` to `src/home/film/stills/`    |
| Land, clouds and boat, then the stills | `just bay`, then `just bay-view-scene` (needs Blender) | also `src/files/` to `src/home/film/files/` |

Make the stills again after any change that shows in the first live picture: the
openings, the light, the boats or the land. Otherwise the picture jumps when the
film begins.

The film's code exists in both projects. Carry a change over to the other one
before making stills there. The formatting differs, so compare the meaning, not
the lines.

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

Two addresses help:

- `/?time` lists when each step of the start was done, on a phone too. A first
  visit with new shaders is the one that counts, because browsers keep finished
  shaders.
- `/?seed=7`, or any other number, repeats a visit. It shows another still for an
  instant at the start, because the script in the HTML does not know the number.
  Normal visits don't do that, so check the start without it.

In a browser, look at:

- The start: the still turns into the film without a jump.
- The overview: point at a link, and the camera waits.
- The dive: the links fold into the button.
- The menu: hovering opens it, leaving closes it, a click keeps it open. Escape
  and a click elsewhere close it. On a phone, a tap opens and closes it.
- The keyboard, reduced motion, and windows that are narrow or very low.
- Safari as well as Chrome, and a real iPhone for speed. A fast computer hides a
  slow start.

Merging to `main` publishes the site.

## When something is wrong

| Problem                                       | Look at                                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A slow start on a phone                       | `/?time`, then "Keeping the start quick" in the film's README. The cause is usually the shaders |
| The picture jumps when the film begins        | Old stills, or a change in the opening. Make the stills again                                   |
| An icon jumps when it begins to move          | Old `.webp` stills in `src/home/icons/`                                                         |
| It works in development but not in the build  | A script in the HTML uses something from outside itself. See "Rules that are easy to break"     |
| The film's data is "not found" in development | `configureServer` in `scripts/home-film-plugin.ts`                                              |
| The build says "is in no file"                | A file named at the top of `scripts/home-film-plugin.ts` was moved or renamed                   |
| Wrong colors only in Safari                   | Pictures for the film must have no transparency, and go to the graphics card as plain bytes     |
