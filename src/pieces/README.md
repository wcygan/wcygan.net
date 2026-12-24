# Pieces

The look of the site's pictures, controls and text. Everything is a flat shape
with a thickness. Seen from above it is 2D. Lean the same scene and it is 3D.
Both are plain SVG, so there is no 3D engine to load.

[`catalog.ts`](./catalog.ts) has one of everything: 18 shapes, 4 arrows and 12
pictures.

## Make a picture

Copy the closest one from the catalog and change what it says.

```tsx
import { follow, list, Picture, type Scene } from "~/pieces";

const log: Scene = () => list([1, 2, 3, follow(4)]);

<Picture scene={log} label="Four records in order. The last one is new." />;
```

You say what goes beside what. The spacing, the light and the size of the text
are decided here. A scene is a function because it is laid out twice, for a wide
page and for a phone. Ask `onPhone()` when a phone needs another arrangement.

| To show                   | Use                       |
| ------------------------- | ------------------------- |
| what comes after what     | `list(…)`                 |
| the way something takes   | `row(…)` and `link(…)`    |
| a few among many          | `field(…)`                |
| who says what to whom     | `conversation(…)`         |
| one that leads to several | `tree(…)`                 |
| how full something is     | `tank(…)`                 |
| when                      | `axis(…)`                 |
| steps that start again    | `ring(…)`                 |
| how much, compared        | `bars(…)`                 |
| how far behind            | `tracks(…)`               |
| how many agree            | `beads(…)` and `cut(…)`   |
| what two groups share     | `area(…)`                 |
| words beside or below     | `note(…)`, `captioned(…)` |

## Rules

- **One shape, one meaning.** Color says whether to follow a piece, and a name
  says which one it is.
- **Flat to read, tilted to see how much.** Nothing is printed on a tilted piece.
- **Across is order, up is how much, down is what happens next.**
- **Solid is there, dashed is not.**
- **Orange is the one thing to follow.** Blue is the other, when there are two.
  Color never says anything alone.
- **An arrow goes from border to border.** Put the two pieces `space.link` apart,
  and `link(…)` does the rest. A `line(…)` you place by hand needs `touch()`
  between its end and a border. `sidesAt(piece, y)` says where the border is.
- **Nothing is piled up.** A pile hides how many there are.
- **If it has a side, you can press it.** On a flat page only controls have one.

## Show a change

Give `Picture` several scenes, and it moves through them once, when the reader
reaches it. A piece with an `id` travels, and the rest fades. Never add a button
that plays or repeats.

Add a control only when the reader can ask "what if?": `Choice` for two to five
situations, `Switch` for one thing that is there or not, `Slider` for an amount,
and `Button` for something that takes time, with `Problem` if it fails. Pass every
state in `room`, so the picture keeps its size.

## Write a post

```mdx
---
title: Fanout
date: August 6, 2026
description: When service calls multiply downstream
idea: One request at the top becomes six at the bottom.
tags: [Architecture, Microservices]
---

import { Sources } from "~/pieces";
import { Multiply } from "./fanout";

A short paragraph that needs the picture.

<Multiply />
```

1. Say the one thing in `idea`, in one or two short sentences. If you can't, there
   are two posts. The page shows it below the title.
2. Draw what the reader has to see to believe it, in `fanout.tsx` beside the post.
   Export each drawing, and nothing else. `posts.test.tsx` finds it there.
3. Write only what the drawing doesn't say. Keep the names in both the same.
4. End with `Sources`. Its heading is "Read more".

`Chip` is a piece in a sentence, so it looks like the one in the picture. `Facts`
is up to four numbers, and `Note` is an aside. All the rest is plain Markdown. To
mark a line of code, write its number after the language, as in `sql {3}`. A
picture that another program drew goes in a `<figure className="pieces-drawn">`,
which leaves it as large as it is.

The route puts the post inside `.pieces-post`, where these styles apply.

## What belongs here

Only what any post could use. A drawing that one post needs lives with that post,
in `src/posts`.

`bunx vitest run src/pieces src/posts` draws the whole catalog and every drawing in
a post, in all their states and at every width. It fails if words overlap, a line
runs through them, an arrow misses a border, or a shape is not in the catalog.
