# The film on the home page

An evening on Geneva Lake, Wisconsin, that is never the same twice. It opens high
above one of 16 places on the shore, looks across the water, dives to a Baja 236,
circles it, and then follows it around the whole lake. People can look around,
move closer, or visit other boats and places. It draws with WebGL 2 directly,
without any library.

Add `?seed=7`, or any other number, to the address to see the same visit again.
0 to 31 each pick one of the 32 beginnings: 16 places, each with two sets of boats.

## Where things are

| Path                                                  | What it holds                                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `play.ts`                                             | Runs the film, from its first byte to its last picture. It needs nothing from React                  |
| `BayView.tsx`                                         | The words and the buttons. `HomePage.tsx` puts the name, the links and the menu on top of it         |
| `bay-view.css`, `bay-tools.css`                       | How the first picture looks, and then everything that comes later                                    |
| `openings.ts`                                         | The 32 ways a visit begins                                                                           |
| `still.ts`, `stills/`, `blur.avif`                    | The still picture of each, shown until the film is there, and a tiny blurred one that comes earlier  |
| `first.ts`                                            | Scripts that the build writes into the page's HTML, to begin before any other code                   |
| `load/`                                               | Fetches the data and hands it to three workers. Tries again on a bad connection                      |
| `pack/`, `files/`                                     | The format of the data, and the data                                                                 |
| `draw/`                                               | The shaders, the light, and everything else that talks to the graphics card                          |
| `scene/index.ts`                                      | Builds the scene, answers people, and draws every picture                                            |
| `scene/director.ts`                                   | The camera                                                                                           |
| `scene/voyage.ts`                                     | The Baja's way around the lake                                                                       |
| `scene/groups.ts`, `traffic.ts`                       | Which other boats travel together, and how each of them moves                                        |
| `scene/boats.ts`, `hull.ts`, `sail.ts`, `mailboat.ts` | How every boat but the Baja is built, with `kit.ts` for its shapes. `nooks.ts` darkens their insides |
| `scene/figure.ts`, `people.ts`                        | How people are built, and what they wear and do                                                      |
| `scene/models.ts`, `copies.ts`                        | The four models of every boat, and which copies are drawn with which                                 |
| `scene/subjects.ts`, `landmarks.ts`                   | Names, facts and best views of boats and of places                                                   |
| `scene/places.ts`                                     | How much room there is on the water, and what belongs to each group of anchored boats                |
| `scene/world.ts`, `blocks.ts`, `block.ts`             | The whole lake from far away, which parts of it are there up close, and what is made of one          |
| `scene/ground.ts`, `houses.ts`, `piers.ts` …          | What stands on such a part: also `beach.ts`, `furniture.ts`, `grove.ts`                              |
| `scene/crowns.ts`, `trees.ts`                         | How each kind of tree grows, and how trees are drawn                                                 |
| `scene/math.ts`                                       | Points, turns and a camera, named as in three.js. Only the small part of it that is used here        |
| `scene/pace.ts`                                       | Even motion, and less detail on devices that can't keep up                                           |

## How the whole lake fits

The lake is 12 kilometres long, and its data has 4 MB. A visit needs only a small
part of that.

- The lake lies in 720 blocks, each 384 metres wide. All of them have a plain
  version, for when they are far away. The painter always has all of those, in one
  piece. The 193 blocks on the shore, in its evening shadow, and around Yerkes
  Observatory also have a fine one, in a file of its own, with about 5 kB: ground, trees,
  houses, piers and boats.
- `scene/blocks.ts` fetches a block when its nearest side is less than 700 metres
  away, or soon will be. A worker makes it, and the page then puts one part of it on
  the graphics card after each picture, so that no picture is late. Beyond 1,050
  metres it goes again. The number of blocks on the card stays the same, however long
  the film runs.
- Boats don't fill the lake either. They come in 37 groups, such as a family with a
  tube or a race of sailboats. When a group has fallen far behind and nobody sees it,
  it turns up somewhere ahead. Only the mail boat goes all the way around on its own.
  Boats at piers and on moorings belong to the shore, as do the rafts to swim from,
  and come and go with its blocks.
- The Baja's way grows one bend at a time. `scene/outline.ts` knows how far every
  place is from the shore. A chart in `land.bin` says how much room there is between
  piers, moorings and shallows.
- A flight across the whole lake leaves out its middle. The camera speeds up, the last
  picture of the start melts into the first one of the arrival, and it slows down
  again: `leap` in `scene/index.ts`, `FAR` and `LEG` in `scene/director.ts`. The far
  end has 8 seconds to load meanwhile.

x runs east, y up and z south, in metres. The middle of Williams Bay is at 0, 0.

## How a visit starts

Each step begins as early as it can, and nothing waits for React.

1. The first 14 kB of the HTML bring the name, the links with their icons, the
   scripts of `first.ts`, and a blurred picture of the place where the visit begins.
   The text of the four shaders in `FIRST` comes after them.
2. The first script asks for the still, then for the film's code, the workers' code
   and the one file that this visit begins with, such as `start-7-tall.bin`. The still
   comes up softly over the blurred picture, and makes it sharp.
3. Each shader goes to a worker with a canvas of its own, as soon as its text is
   there. Browsers remember finished shaders, so the page's canvas then gets the
   same ones in no time. Firefox doesn't, so there the page prepares them itself.
4. The three workers start after the browser has painted once. `early` cuts the file
   apart while it arrives, and gives every part to its worker as soon as all of it is
   there.
5. `play.ts` builds the scene, and draws its first picture exactly where the still
   is. The film then comes up softly over the still.
6. The rest of the page, React included, is fetched once all of that file is there,
   and runs once the scene is built.
7. The shaders in `LATE`, better versions of two of the first, the photo of the land,
   the clouds, the lake beyond the first view, and the details of the boats and the
   people come last. Shadows, wind, wakes and the glow of the light fade in, so nobody
   sees them arrive.

The still and the first picture must therefore have none of what comes in step 7.

Nobody should ever see one picture jump to another. So whatever stands in for the
film has to show the same view, and has to give way slowly.

People who prefer less motion, save data or have a very slow connection get only the
still and a Play button. Without JavaScript there is always the same still:
`lonelyStyle` in `first.ts`.

## Keeping the start quick

The first version took ten seconds on an iPhone, because the phone was preparing
48 shaders one after another. These rules keep that time below one second. Add
`?time` to the address to see how long each step took.

**What a connection does**

- A server sends ten packets, 14.6 kB, and then waits for an answer, which takes a
  phone 60 milliseconds or more. So everything that people see at first has to fit
  into the first 14.6 kB of the HTML, after compression. Now it takes 13.5 with the
  headers. Styles that only matter later come behind it, from `bay-tools.css` and
  `home-menu.css`.
- Everything for the first live picture is in one file for each opening and shape,
  because one request is quicker than six. It holds only what that picture shows.
- Code comes in the order in which it is asked for. The still comes with `fetch`.

**What Safari does differently**

- It paints nothing before the page has more than 200 letters of text, or before
  everything has loaded. The description of the film in `BayView.tsx`, which screen
  readers read, is long enough. Don't make it shorter.
- It holds back every request with a low priority while six others are on their way.
  Nothing that the first picture needs may have one there.
- It lets code go before pictures, whatever their priority. That is why the film's
  code is only asked for with a preload at first.
- It shares the connection between all files it has asked for, so there the start file
  waits for the still.

**What a processor does**

- Before the first paint, the page only picks its beginning and places the blurred
  picture. Workers start after that, and the canvas of the page opens after that.
- The text uses only fonts that every device has. Even looking for a font that isn't
  installed takes 5 to 8 milliseconds on a slow phone.
- Nothing else may come before the first picture: no `app.css`, no web fonts, no icons
  that move.

**What a graphics card does**

- Preparing shaders takes a phone longer than anything else at the start. Only the
  four in `FIRST` come before the first picture, and work on all four goes on at once.
- `solid.ts` has a part between `#ifdef FINE` and `#endif`, which is prepared later.
  Among other things it reads the shadows. The first kind of picture that a shader
  reads costs about 30 milliseconds on Apple's hardware, and each further kind 15 to
  30, so the shaders in `FIRST` read only plain ones (`sampler2D`).
- The smallest of the four, `finish`, is prepared first. The graphics card can then
  draw its dot while the larger ones are still being compiled.
- Shaders have no matrices, because Safari takes much longer to prepare those.
- Each shader has one layout for its corners and copies, one kind of picture to
  draw on, and buffers of copies have room for two or more. Safari prepares a
  shader again for every other combination. `draw/uses.ts` lists them all, and
  `tryOut` draws a dot in each of these ways, because a shader is only finished
  once it has drawn.
- Asking the graphics card anything while it prepares shaders stops the page, and
  so does sending it much. So a worker does the asking, the page takes over the
  finished shaders only when that worker is through, and `Painter` keeps what it has to
  send until then.
- Photos are sent to the graphics card as plain bytes. Safari takes ten times as
  long for sRGB pictures.
- Eight seconds of the film happen before the first picture, so that every boat
  already has a wake. `HEAD_START` in `scene/traffic.ts` lists their steps. Boats at
  anchor sit them out, and nobody throws spray yet.

The build finds out which files hold the film's code, and writes their names into the
page: `scripts/home-film-plugin.ts`. `scripts/home-film-html.ts` takes out the
framework's own order to run the page first.

## Does it start later now?

`bun run bench:start` compares the built page of the working copy with that of the
last commit. Run `bun run build` first. It opens both in turn, each time as a first
visit in a window that knows nothing of any other, over a connection that delivers
packets as a phone's does.

| Option               | Use                                                                            |
| -------------------- | ------------------------------------------------------------------------------ |
| `--against=main`     | Compare with another commit, branch or tag, or with the folder of a built site |
| `--connection=cable` | A quick line, where shaders take longer than the data                          |
| `--shape=desk`       | A large window with the wide still, instead of a phone's                       |
| `--slower=5`         | A processor that is five times slower than this computer's                     |
| `--visits=24`        | Open both more often, when a small change matters                              |
| `--every`            | List every step, and what came through the connection                          |

It measures Chrome only, and the graphics card is this computer's. So check a change
in Safari and on a phone with `?time` too. A first visit with new shaders is the one
that counts, because browsers keep finished shaders.

## How a picture is drawn

1. The shadows, as the sun sees the boats, into a picture of their own.
2. What the lake mirrors, seen from below the lake and a good deal smaller. It also
   holds how far away everything is, so each wave can mirror the right place. While
   the camera hardly moves, it serves for two pictures.
3. The wind, the wakes and the foam on the lake, at half size.
4. The land, the boats and the trees; the sky behind them; the lake over them; then
   windows and spray. The sky is only drawn above the horizon.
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
- The shaders first subtract the camera's place from every other place (`clip` in
  `draw/light.ts`). Eight kilometres from the middle of the map, small things would
  tremble otherwise.
- In the shade of the trees, the eye gets used to the dark: `Glare` in
  `scene/views.ts`.

## Boats and people

87 boats travel, drift or lie at anchor. Another 2,620 lie at piers, and 360 on
moorings. With the shore around the camera come 500 to 900 people. What keeps all of
that cheap:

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
| frame rate  | The number of pictures drawn per second over the last 5 seconds and the current target rate                                                                               |
| quality     | The place on the ladder in `scene/pace.ts`, and the row of `LEVELS` in `scene/index.ts`. 1 is the most detail. Phones begin with scenery 2                                |
| resolution  | The size of the picture in pixels, and pixels per CSS pixel. At most 2.25 on phones, 2 elsewhere                                                                          |

The film tries every refresh the browser offers, including 120 Hz on a phone.
At 120 Hz the camera and water move every frame, shadows near the boat update
at 60 Hz and the soft glow at about 30 Hz. The lake can reuse a reflection for
up to four frames, accounting for how the boat and camera moved. A sharp turn,
a zoom or another boat moving nearby brings the next reflection forward.

If the film keeps missing refreshes, it first
tries a slightly smaller picture, then full resolution at every other refresh.
After a smooth stretch it tries to go faster again.

A browser can also set a slower pace. In Low Power Mode, Safari showed 24
pictures a second on an iPhone, whatever was drawn. When the timing suggests a
cap, `draw/budget.ts` puts a fence after a normal frame and checks it later.
If the graphics card finished in time, the film keeps its detail. Drawing never
waits for this check.

`readings.ts` does the sums and `time.ts` shows them.

## Is it slower now?

`bun run bench:film` compares the working copy with the last commit, in about 15
seconds. Two development servers and two copies of Chrome draw the same visit in
turn, much faster than it would play. The command moves the film's clock itself,
so the screen's 60 pictures a second don't hide what a picture costs.
After timing, it checks that the working copy has one film callback queued
and that it draws on every turn of a simulated 120 Hz clock.

| Option           | Use                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `--against=main` | Compare with another commit, branch or tag                                                    |
| `--shape=phone`  | A phone's picture with nine times the dots, so that they take most of the time, as on a phone |
| `--visit=13`     | Draw another visit. Places differ, so look at two or three                                    |
| `--rounds=6`     | Load both more often, when a small change matters                                             |
| `--seconds=60`   | Draw more of the visit, when the change shows only late in it                                 |

- "all" is the whole time per picture. "script only" is the part before the
  graphics card finishes, which a phone's slower processor feels most.
- A row says "slower" or "faster" only when every round agrees on more than 2%, or
  5% for the script.
- It always draws the most detail. On a fast Mac the lower levels cost nearly the
  same, so they would show nothing new.
- It says nothing about the start, nor about heat. Use `bench:start` for the one,
  and `?time` on a phone for the other.
- Don't save files while it runs, because that reloads the film.

## Making the stills and the data

The stills have to match the first live picture exactly. Make them again after any
change that shows in it: the openings, the light, the boats, the land or a shader
in `FIRST`.

```bash
bun scripts/film/stills.ts
```

That draws all 64 stills, `blur.avif`, `blur.json` and `public/home/share.jpg` with
the film itself, in half a minute. It needs Google Chrome. A still shows a little more
than the window, and `place` in `still.ts` turns and enlarges it to the view of the
first picture. The numbers there are those of `SHAPES` and `openingHeight` in
`openings.ts`. The first colors, in `bay-view.css`, are the average of the stills, and
`blur.json` has the color of the sky at the upper edge of each.

The file that a visit begins with holds what its first picture shows, and where all
boats are. Make those files again before the stills, after any change to the
openings, the data, the groups of boats, or the ways that boats and the camera take:

```bash
bun scripts/film/starts.ts
```

To add an opening, choose `eye` and `toward` in `openings.ts` and run both scripts.
`starts.ts` looks for good places for the boats by itself. `FILM=all bun run test src/home`
says whether they lead to a good visit.

The measurements of the lake, the Blender model of the boat and the photos are in
the `baja-boat-236` project. Its `docs/geneva-lake.md` tells how the lake is made
from them. These scripts bring everything here, and make it small. Each takes the
folder of that project:

| Script in `scripts/film/` | What it makes                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------- |
| `bring-lake.ts`           | All blocks, `land.bin` with everything known about the lake, `far.bin` with its photo, and `clouds.bin` |
| `pack-boat.ts`            | The Baja: a simple one, `lite.bin`, and one with everything, `baja.bin`                                 |

After either of them, run `starts.ts` and then `stills.ts`.

## Tests

`bun run test` follows a few visits without drawing them. It fails if the camera
jumps, turns too fast, comes too close to a boat or loses the Baja, or if boats
collide, touch the shore, a pier or a mooring, or leave the Baja alone. After a change
to the camera, the boats or the openings, follow all of them with
`FILM=all bun run test src/home`, which takes a few minutes.

## Sources

| Part                                                     | Source                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Ground, houses and trees                                 | USGS laser survey of 2017, and of 2025 at Cedar Point, with outlines of houses from OpenStreetMap |
| Shoreline, piers, and the boats at them and on moorings  | USDA aerial photos of 2020 and 2022, partly in infrared, which shows water as black               |
| Ground picture                                           | The aerial photo of August 2020                                                                   |
| Footpath, beaches and ponds                              | OpenStreetMap                                                                                     |
| What is said about places                                | `scene/landmarks.ts` has a link beside each fact that needs one                                   |
| Baja 236                                                 | A model built from photos of the real boat                                                        |
| Other boats                                              | Drawn to published or typical lengths                                                             |
| People, animals, traffic, races, clouds and their routes | Made up                                                                                           |

The page must credit "© OpenStreetMap contributors" and link to
<https://www.openstreetmap.org/copyright>. Don't use the film for navigation.
