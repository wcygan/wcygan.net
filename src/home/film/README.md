# The film on the home page

An evening on Williams Bay, Wisconsin, that is never the same twice. It opens
high above one side of the bay, looks across it, dives to a Baja 236, circles it, and
then follows it around the bay. People can look around, move closer, or visit
other boats and places. It draws with WebGL 2 directly, without any library.

Add `?seed=7`, or any other number, to the address to see the same visit again.
0 to 31 each pick one of the 32 beginnings.

## Where things are

| Path                                                  | What it holds                                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `play.ts`                                             | Runs the film, from its first byte to its last picture. It needs nothing from React                  |
| `BayView.tsx`, `bay-view.css`                         | The words and the buttons. `HomePage.tsx` puts the name, the links and the menu on top of it         |
| `openings.ts`, `still.ts`, `stills/`                  | The 32 ways a visit begins, and the still picture of each, shown until the film is there             |
| `sketch.ts`                                           | A soft sketch of each of the 16 places, shown until the still is there                               |
| `first.ts`                                            | Scripts that the build writes into the page's HTML, to begin before any other code                   |
| `load/`                                               | Fetches the data and hands it to three workers. Tries again on a bad connection                      |
| `pack/`, `files/`                                     | The format of the data, and the data                                                                 |
| `draw/`                                               | The shaders, the light, and everything else that talks to the graphics card                          |
| `scene/index.ts`                                      | Builds the scene, answers people, and draws every picture                                            |
| `scene/director.ts`                                   | The camera                                                                                           |
| `scene/voyage.ts`, `traffic.ts`                       | The ways of the Baja and of all other boats                                                          |
| `scene/boats.ts`, `hull.ts`, `sail.ts`, `mailboat.ts` | How every boat but the Baja is built, with `kit.ts` for its shapes. `nooks.ts` darkens their insides |
| `scene/figure.ts`, `people.ts`                        | How people are built, and what they wear and do                                                      |
| `scene/models.ts`, `copies.ts`                        | The four models of every boat, and which copies are drawn with which                                 |
| `scene/subjects.ts`, `places.ts`                      | Names, facts and best views; anchored boats, buoys and piers                                         |
| `scene/crowns.ts`, `trees.ts`, `woods.ts`             | How each kind of tree grows, how trees are drawn, and where they stand                               |
| `scene/math.ts`                                       | Points, turns and a camera, named as in three.js. Only the small part of it that is used here        |
| `scene/pace.ts`                                       | Even motion, and less detail on devices that can't keep up                                           |

## How a visit starts

Each step begins as early as it can, and nothing waits for React.

1. The HTML brings the sketches, the name, the links, the scripts of `first.ts`,
   and the text of the four shaders in `FIRST`. The first thing to see is the
   sketch of this visit's place, together with the name and the links.
2. The first script asks for the still, then for the film's code, the workers and
   `bay.bin`. The still comes up softly over the sketch, and makes it sharp.
3. Each shader goes to a worker with a canvas of its own, as soon as its text is
   there. Browsers remember finished shaders, so the page's canvas then gets the
   same ones in no time. Firefox doesn't, so there the page prepares them itself.
4. `early` cuts `bay.bin` apart while it arrives, and gives every part to its
   worker as soon as all of it is there.
5. `play.ts` builds the scene, and draws its first picture exactly where the still
   is. The film then comes up softly over the still.
6. The rest of the page, React included, is fetched once all of `bay.bin` is
   there, and runs once the scene is built.
7. The five shaders in `LATE`, better versions of two of the first, and the details
   of the boats and the people come last. Shadows, wind, wakes and the glow of the
   light fade in, so nobody sees them arrive.

The still and the first picture must therefore have none of what comes in step 7.

Nobody should ever see one picture jump to another. So whatever stands in for the
film has to show the same view, and has to give way slowly.

## Keeping the start quick

The first version took ten seconds on an iPhone, because the phone was preparing
48 shaders one after another. These rules keep that time below one second. Add
`?time` to the address to see how long each step took.

- Preparing shaders takes a phone longer than anything else at the start. Only the
  four in `FIRST` come before the first picture. `solid.ts` has a part between
  `#ifdef FINE` and `#endif`, which is prepared later.
- The smallest of the four, `finish`, is prepared first. The graphics card can then
  draw its dot while the larger ones are still being compiled.
- Shaders have no matrices, because Safari takes much longer to prepare those.
- Each shader has one layout for its corners and copies, one kind of picture to
  draw on, and buffers of copies have room for two or more. Safari prepares a
  shader again for every other combination. `draw/uses.ts` lists them all, and
  `tryOut` draws a dot in each of these ways, because a shader is only finished
  once it has drawn.
- Asking the graphics card anything while it prepares shaders stops the page, and
  so does sending it much. So a worker does the asking, and `Painter` keeps what it
  has to send until the shaders are done.
- Photos are sent to the graphics card as plain bytes. Safari takes ten times as
  long for sRGB pictures.
- Safari lets code go before pictures, whatever their priority. That is why the
  still comes with `fetch`, and why the film's code is only asked for with a
  preload at first.
- Eight seconds of the film happen before the first picture, so that every boat
  already has a wake. `HEAD_START` in `scene/traffic.ts` lists their steps. Boats at
  anchor sit them out, and nobody throws spray yet.
- Nothing else may come before the first picture: no `app.css`, no web fonts, no
  icons that move.
- A new connection brings only about 14 kB in its first round trip. Everything up to
  the sketch has to fit in there, so the pictures of the icons come after it in the
  HTML, and the shaders last.
- The build finds out which files hold the film's code, and writes their names
  into the page: `scripts/home-film-plugin.ts`. `scripts/home-film-html.ts` takes
  out the framework's own order to run the page first.

## How a picture is drawn

1. The shadows, as the sun sees the boats, into a picture of their own.
2. What the lake mirrors, seen from below the lake and a good deal smaller. It also
   holds how far away everything is, so each wave can mirror the right place. While
   the camera hardly moves, it serves for two pictures.
3. The wind, the wakes and the foam on the lake, at half size.
4. The land, the boats and the trees; the sky behind them; the lake over them; then
   windows and spray.
5. The finish: glow, the colors of film, and a little sharpness.

- The sun stands still, at `SUN_AT` in `draw/sun.ts`. The long evening shadow of the
  shore is in the data, and only the shadows around the boat are drawn.
- Trees far away are cards. Each kind is grown, lit and painted from eight sides at
  the start. Behind the shore, one card shows a whole stand of trees.
- On screens with fine dots, the picture has three quarters of their dots in each
  direction, with four samples per pixel. The finish sharpens it, and the browser
  stretches it to the screen. Nobody can tell the difference. Up to three dots per
  CSS pixel count on phones, and up to two on computers.
- Colors are kept as a root of the amount of light (`kept` and `opened` in
  `draw/light.ts`), so eight bits are enough, and a little grain hides the steps.
- In the mirror, opacity says how far away a thing is. Graphics cards also use it to
  decide how many samples a leaf covers, which left a grid of dots on the water. So
  the trees there have a small shader of their own, the part of `leaf.ts` where
  `MIRRORED` is defined.
- In the shade of the trees, the eye gets used to the dark: `Glare` in
  `scene/views.ts`.

## Boats and people

There are 164 boats and about 900 people. What keeps that cheap:

- **Four models each.** They run from about 50 to 20,000 triangles for a motorboat,
  and from 120 to 4,800 for a person. `copies.ts` picks one by how many pixels a
  metre covers, on the screen, in the mirror and among the shadows. The two simpler
  ones are made before the first picture and the two finer ones after it.
- **Small buffers.** Each kind of thing has its own, and only copies that moved are
  written again. Copies that nobody would see are left out.
- **Fewer steps.** Boats that are small or out of sight move about 20 times a second,
  and small people every third picture. Sails and flags out of sight don't move.
- **Spray flies by itself.** `Spray` only writes down where and how fast each drop
  was thrown, and the shader works out where it is now.
- **Shade that is worked out once.** `nooks.ts` looks at each boat from 14
  directions, and tells every corner how much of the sky it sees. That is why
  cockpits and cabins are darker inside.

All of them have to keep clear of each other. `test/traffic.test.ts` watches them for
half an hour, and sailboats in a race for ten minutes of each visit.

## The whole screen of an iPhone

Safari on iOS 26 lets a page show behind its lower bar, and takes the color of the
bar at the top from the page.

- `home.css` makes the film 100 pixels taller there (`--under`). Whatever has to
  stay in sight adds `var(--under)` to its distance from the bottom.
- `.home-sky` is a narrow strip at the top that gives Safari its color.
  `draw/edge.ts` reads the color of the sky there from the picture, and never waits
  for it. Safari remembers a color for each element, so `play.ts` puts a new strip
  in the place of the old one.
- The iPhone simulator can't compare depths, which shadows need. There, everything
  near the camera lies in shadow. Real iPhones have the sun.

## How the film runs

`?time` also shows how the film runs, twice a second. Nothing is sent anywhere.

| Reading     | What it says                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| frame time  | The median and the longest time from one picture to the next, over the last 5 seconds. It is not the time that drawing takes, so it is never below what the screen allows |
| late frames | Pictures that took more than one and a half times as long as wanted, over the last 5 seconds and since the film started                                                   |
| quality     | The place on the ladder in `scene/pace.ts`, and the row of `LEVELS` in `scene/index.ts`. 1 is the most detail. Phones begin with scenery 2                                |
| resolution  | The size of the picture in pixels, and pixels per CSS pixel. At most 2.25 on phones, 2 elsewhere                                                                          |

When pictures come late, the film first times one drawing. If that is quick, then
something else sets the pace, and the detail stays. In Low Power Mode, Safari
showed 24 pictures a second on an iPhone, whatever was drawn.

`readings.ts` does the sums and `time.ts` shows them.

## Is it slower now?

`bun run bench:film` compares the working copy with the last commit, in about 15
seconds. Two development servers and two copies of Chrome draw the same visit in
turn, much faster than it would play. The command moves the film's clock itself,
so the screen's 60 pictures a second don't hide what a picture costs.

| Option           | Use                                                           |
| ---------------- | ------------------------------------------------------------- |
| `--against=main` | Compare with another commit, branch or tag                    |
| `--rounds=6`     | Load both more often, when a small change matters             |
| `--seconds=60`   | Draw more of the visit, when the change shows only late in it |

- "all" is the whole time per picture. "script only" is the part before the
  graphics card finishes, which a phone's slower processor feels most.
- A row says "slower" or "faster" only when every round agrees on more than 2%, or
  5% for the script.
- It always draws the most detail at 1440 × 900. On a fast Mac the lower levels
  cost nearly the same, so they would show nothing new.
- It says nothing about the start, nor about heat. Use `?time` on a phone for
  those.
- Don't save files while it runs, because that reloads the film.

## Making the stills and the data

The stills have to match the first live picture exactly. Make them again after any
change that shows in it: the openings, the light, the boats, the land or a shader
in `FIRST`.

```bash
bun scripts/film/stills.ts
```

That draws all 64 stills, the 16 sketches in `stills/sketches.json` and
`public/home/share.jpg` with the film itself, in half a minute. It needs Google
Chrome. A still shows a little more than the window, and `place` in `still.ts` turns
and enlarges it to the view of the first picture. The numbers there are those of
`SHAPES`, `SKETCH` and `openingHeight` in `openings.ts`. Browsers that can't draw a
sketch show the colors in `bay-view.css`, which are the average of the stills.

A sketch is a line of 262 letters. Each letter says how strong one broad wave of
light or color is, and `draw` in `sketch.ts` adds them up. All 16 take 4 kB.

To add an opening, choose `eye` and `toward`, and then two numbers for `starts` that
put the Baja near the middle of the picture. `FILM=all bun run test src/home` says
whether they lead to a good visit.

The measurements of the bay, the Blender model of the boat and the aerial photos
are in `bay-view/` of the `baja-boat-236` project. These scripts bring them here,
and make them small:

| Script in `scripts/film/` | What it makes                                                            |
| ------------------------- | ------------------------------------------------------------------------ |
| `bring-land.ts`           | The land and its trees, and where the woods behind the shore stand       |
| `shrink-pictures.ts`      | The photos of the land and the clouds                                    |
| `pack-boat.ts`            | The Baja: a simple one in `bay.bin`, and one with everything, `baja.bin` |

`bay.bin` is one file, because one request is quicker than six. It starts with the
sizes of its parts, and `pack/bay.ts` lists them in their order. Each script
replaces only its own parts.

## Tests

`bun run test` follows a few visits without drawing them. It fails if the camera
jumps, turns too fast, comes too close to a boat or loses the Baja, or if boats
collide. After a change to the camera, the boats or the openings, follow all of
them with `FILM=all bun run test src/home`, which takes about half a minute.

## Sources

| Part                                                     | Source                                                    |
| -------------------------------------------------------- | --------------------------------------------------------- |
| Shorelines, houses, treetops and piers                   | USGS laser scan of 2025, with outlines from OpenStreetMap |
| Ground picture                                           | USGS and USDA aerial photos                               |
| Baja 236                                                 | A model built from photos of the real boat                |
| Other boats                                              | Drawn to published or typical lengths                     |
| People, animals, traffic, races, clouds and their routes | Made up                                                   |

The page must credit "© OpenStreetMap contributors" and link to
<https://www.openstreetmap.org/copyright>. Don't use the film for navigation.
