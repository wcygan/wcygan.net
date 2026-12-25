# Pieces

The look of the site's pictures, controls and text. Everything is a flat shape
with a thickness. Seen from above it is 2D. Lean the same scene and it is 3D.
Both are plain SVG, so there is no 3D engine to load. A post that explains how
something works shows [the system at work](#show-a-system-at-work) instead.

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
state in `room`, so the picture keeps its size. A button that changes its text has
`room` for the longest one.

## Show a system at work

Draw what an engineer looks at: tables, logs, code, terminals, timelines, and named
services with messages between them. Use their real names, data and states. No
metaphor, no toy. Copy the post that is closest:

| To show                                | Use                                      | Copy                   |
| -------------------------------------- | ---------------------------------------- | ---------------------- |
| services that pass something on        | `Ground`, `Table`, `Log`, `Wire`         | `/change-data-capture` |
| a write that comes to another server   | the same, with a `Session` above         | `/replication`         |
| two people at the same data            | a `Table` between two `Typed` statements | `/optimistic-locking`  |
| machines that agree, or lose contact   | `Rack` and `Unit` from `rack.tsx`        | `/consensus`           |
| what takes how long, and what waits    | `Screen`, `Ruler`, `Bar` in `screen.tsx` | `/fanout`              |
| what is in memory, and what is on disk | `Board`, `Memory`, `Drive`               | `/commit-log`          |

- **Only what the lesson needs.** Memory, drives and processors are for the posts about
  memory and disk: `/commit-log`, `/database-indexing` and `/the-big-database-at-work`.
  Anywhere else they are decoration, and hide the parts that matter.
- **One step at a time.** `useServer` runs them in order. `type` and `print` write in the
  session, `send` moves something along its way, and `look` puts the red box around one
  place, with one short sentence. A reader has to read it and find the box before the next.
- **The red box is around exactly what the sentence is about.** While something is on its
  way, that is the whole table. Once it is there, it is the line. `lineOf` and `close`
  give the box of a line, and `roomy` rows leave space for it.
- **It starts with its end.** The server renders a finished moment that makes sense alone,
  and `Stage` plays the steps once, when the reader reaches the picture. With reduced
  motion, and in tests, every step is there at once.
- **A press always works,** also in the middle of something else. A new run stops the one
  before it, and `aside` holds it for a moment. Only a button that plays the same steps
  again waits until they are over. It has `replays`, and is gone with reduced motion.
- **It fits on a phone,** with its sentence and its controls: at most about 720 pixels.
- What depends on timing or on rules goes in a file without a picture, as in
  `consensus.raft.ts`. Test that, and in `<slug>.test.tsx` what each control does.

[`model`](./model) and `scripts/models` can build, draw and test a machine in real 3D. No
post shows one now. `notes/post-models/README.md` says why.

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
runs through them, an arrow misses a border, a shape is not in the catalog, or a
system at work has no test of its own.
