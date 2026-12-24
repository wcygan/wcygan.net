# Pieces

The look of the site's pictures, controls and article text. Everything is a flat
shape with a thickness. Seen from above it is a 2D picture. Lean the same scene
and it is a 3D one. Both are plain SVG, drawn before the page is sent, so there
is no 3D engine to load and a picture is there before any script runs.

## Make a picture

1. Find the closest one in [`examples/`](./examples/index.ts). Each says when to
   use it.
2. Copy its scene and change what it says.
3. Put it in the post with a `label` that says what it shows.

```tsx
import {
  follow,
  grid,
  list,
  machine,
  note,
  Picture,
  type Scene,
} from "~/pieces";

const copies: Scene = () =>
  grid([
    [machine("A"), list([1, 2, 3, follow(4)]), note("stored")],
    [machine("C"), list([1, 2, 3, null]), note("not yet", { quiet: true })],
  ]);

<Picture scene={copies} label="A has stored record 4. C has not yet." />;
```

You say what goes beside or below what. The spacing, the light and the size of
the text are decided once, here. A scene is a function because it is laid out
twice, for a wide page and for a phone. Ask `onPhone()` when the phone needs a
different arrangement, such as a column in place of a row.

## Pick a shape

A shape says what kind of thing a piece is. Its color says whether to follow it,
and its name says which one it is. So each shape has one meaning, and nothing
else has that shape.

Six are plain. A reader learns them from the name beside them.

| It is                                  | It looks like | Use                       |
| -------------------------------------- | ------------- | ------------------------- |
| data: a row, a message or a value      | a square      | `record("v7")`            |
| a machine or program you run           | a hexagon     | `machine("A")`            |
| anything that keeps data               | a large round | `database("DB")`          |
| something on the move, or a point      | a small round | `request()`               |
| something to do, with more to do after | a pointed bar | `step("Charge the card")` |
| what a thing can be, one at a time     | a pill        | `state("Processing")`     |

The others are pictures of the thing, so there is nothing to learn.

| It is                                   | Use                                   |
| --------------------------------------- | ------------------------------------- |
| somebody using it                       | `person()`                            |
| what they carry                         | `phone()`                             |
| a browser or an app                     | `screen("Rex")`                       |
| a computer somebody else runs           | `cloud()`                             |
| a model, or a program that acts for you | `robot()`                             |
| a way in from outside                   | `tunnel()`                            |
| your own place                          | `home(…)`, around what runs there     |
| a page or a file                        | `sheet("v8")`, or `page(…)` with rows |
| something good for one use              | `ticket("7")`                         |
| money                                   | `coin()`                              |
| held, so nobody else can change it      | `lock()`                              |
| a machine saying it is alive            | `heart()`                             |
| something said                          | `said("Yes")`                         |

A bar in a chart is an amount, not a thing, so none of these apply to it.

Then arrange them.

| You have                      | Use                                                      |
| ----------------------------- | -------------------------------------------------------- |
| things in order, or in memory | `list([1, 2, 3])`                                        |
| a count                       | `stack(3, { on: base() })`                               |
| a few among very many         | `field(19, 8, each)`, or `comb(…)` for machines          |
| something that is not there   | `missing()`, `null` in a list, or `...gone` on any piece |

Add a shape only when nothing here fits and a reader can say what it is with
every word covered. Its outline goes in `shapes.ts` and its size in `tokens.ts`.
`shapes.test.ts` fails when no example uses it.

## Rules

- **Flat to read, tilted to see how much.** Leave `view` out unless height is the
  point. No words are printed on a tilted piece.
- **Across is order, up is how much, down the page is what happens next.**
- **Solid is there, dashed is not.** A dashed line did not arrive, or has not yet.
- **Orange is the thing to follow.** `second` is blue, for when there are two to
  tell apart. The other colors are for sets of three or more, in order. Color
  never says anything on its own: add a word, a shape or a place.
- **No green for good and red for bad.** Use a cross, a dashed place or a word.
- **One big number at most**, with `number()`.

## Show a change

`Moments` puts one picture under each sentence. Give a piece an `id` and it
travels from where it was to where it is. Everything else that differs fades.
Pictures move once, when the reader reaches them, and then stay. With reduced
motion they are simply there.

Give a picture a control only when the reader can ask "what if?". Never add one
that plays, steps or starts again. [`examples/what-if.tsx`](./examples/what-if.tsx)
has one of each. Pass every state in `room`, so the picture keeps its size.

| The reader chooses              | Use                                               |
| ------------------------------- | ------------------------------------------------- |
| one of two to five situations   | `Choice`                                          |
| whether one thing is there      | `Switch`                                          |
| an amount                       | `Slider`                                          |
| to do something that takes time | `Button`, with `working` until there is an answer |

Controls are the only pieces with a visible side on the flat page. If it has a
side, you can press it.

## Write a post

A post is one idea and its strongest pictures: a title, the idea in one sentence
(`Idea`), a picture or a few `Moments`, the catch, and where to read more
(`Sources`). Refer to a piece in a sentence with a `Chip` that looks like it, such
as `<Chip shape="hexagon">C</Chip>`.

| You have                               | Use                                     |
| -------------------------------------- | --------------------------------------- |
| up to four numbers that set the scale  | `Facts`                                 |
| something real, such as a photo or map | `Photo`                                 |
| things with an icon of their own       | `Shelf`                                 |
| something most readers can skip        | `Note`, once                            |
| a book to recommend                    | `Sources`, with its `cover`             |
| a post long enough to get lost in      | `Contents`, beside the column           |
| exact numbers, code, a quote           | plain Markdown, which is styled as well |

Mark the line of code the text is about by its number after the language, as in
`sql {3}`. That needs `followLines()` from `code.ts` among the transformers in
`vite.config.ts`.

The article styles apply inside `.pieces-post`, which replaces `.post-content`
on a post that uses them. The route has to import `pieces.css` itself, because a
post written only in Markdown imports nothing from here.

Set things apart with the five spaces in `rhythm`, which are `--pieces-space-*`
in the stylesheet. `tokens.test.ts` fails if a margin invents its own.

## Files

| File           | What it decides                                                |
| -------------- | -------------------------------------------------------------- |
| `tokens.ts`    | colors, sizes, spaces, corners, the light, the two views       |
| `shapes.ts`    | the outlines, and what each one stands for                     |
| `scene.ts`     | the pieces, and how they are laid out                          |
| `patterns.ts`  | trees, timelines, charts, conversations and other arrangements |
| `draw.ts`      | turning a scene into SVG                                       |
| `motion.ts`    | getting from one moment to the next                            |
| `Picture.tsx`  | the picture on the page                                        |
| `Chip.tsx`     | a piece in a sentence                                          |
| `controls.tsx` | buttons, switches, choices and sliders                         |
| `marks.ts`     | the check and the cross, for words and controls                |
| `parts.tsx`    | the parts of a post                                            |
| `code.ts`      | marking a line of code                                         |
| `pieces.css`   | the theme for all of it                                        |

`bunx vitest run src/pieces` draws every example, and every state a control can
reach, at both widths. It fails if words overlap, a line runs through them, text
gets too small, a picture does not fit, or the stylesheet and `tokens.ts` drift
apart. Add your scene to `examples/` and it is checked too.
