# The film on the home page

An evening on Williams Bay, Wisconsin, that is never the same twice. It opens
high above one side of the bay, looks across it, dives to a Baja 236, circles it, and
then follows it around the bay. People can look around, move closer, or visit
other boats and places. It draws with WebGL 2 directly and only uses the vector
math of three.js.

Add `?seed=7`, or any other number, to the address to see the same visit again.

## Where things are

| Path                             | What it holds                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| `BayView.tsx`, `bay-view.css`    | The component. `HomePage.tsx` puts the name, the links and the menu on top of it        |
| `openings.ts`, `still.ts`        | The 32 ways a visit begins, and the still picture that is shown until the film is there |
| `first.ts`                       | Scripts that the build writes into the page's HTML, to begin before any other code      |
| `load/`                          | Fetches the data and hands it to three workers. Tries again on a bad connection         |
| `pack/`                          | The format of the files in `files/`                                                     |
| `draw/`                          | The shaders, the light, and everything else that talks to the graphics card             |
| `scene/director.ts`              | The camera                                                                              |
| `scene/voyage.ts`, `traffic.ts`  | The ways of the Baja and of all other boats                                             |
| `scene/subjects.ts`, `places.ts` | Names, facts and best views; anchored boats, buoys and piers                            |
| `scene/pace.ts`                  | Even motion, and less detail on devices that can't keep up                              |

## Made elsewhere

The data in `files/`, the pictures in `stills/` and the models of the icons in
`../icons/icons.bin` are made by scripts in `bay-view/` of the `baja-boat-236`
project, which also has the Blender model of the boat and the measurements of the
bay. The code there was the same as here on December 23, 2026, apart from its
formatting, the test runner, and how the styles are loaded.

The stills must match the first live picture exactly. After a change that shows in
that picture, copy the code back there, run `just bay-view-stills`, and copy
`stills/` here.

## Keeping the start quick

The first version took ten seconds on an iPhone, because the phone was preparing
48 shaders one after another. These rules keep that time below one second. Add
`?time` to the address to see how long each step took.

- There are only three shaders. Preparing them takes a phone longer than anything
  else at the start.
- `openCard` asks for `KHR_parallel_shader_compile` before the first shader.
  Otherwise Safari prepares one after another and stops the page meanwhile.
- Each shader has one layout for its corners and copies, and buffers of copies have
  room for two or more. Safari prepares a shader again for every other layout.
- `Painter.begin` draws a dot in every way that a shader is used, while the scene
  is still being built, because a shader is only finished once it has drawn.
- Photos are sent to the graphics card as plain bytes. Safari takes ten times as
  long for sRGB pictures.
- Nothing else may come before the first picture: no `app.css`, no web fonts, no
  icons that move.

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
