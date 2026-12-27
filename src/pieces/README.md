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
metaphor, no toy.

First see how good articles on the same subject draw it, and use that form. Readers
know it already, and it shows what matters there. Then copy the post that is closest:

| To show                                | Use                                             | Copy                                      |
| -------------------------------------- | ----------------------------------------------- | ----------------------------------------- |
| services that pass something on        | `System`, `Connector`, `Table`, `Log`, `Flows`  | `/change-data-capture`                    |
| a write that comes to another server   | `System`, `Log`, `Table`, `Flows`               | `/replication`                            |
| a request that goes in and comes back  | `Connector`, `System`, `Flows`                  | `/anton`                                  |
| one table in parts, or on many servers | `System`, `Table`, `Flows` with `lit`           | `/sharding-versus-partitioning`           |
| who waits, and for how long            | `System`, `Table`, tiles that move up           | `/connection-pooling`                     |
| two writers and a single row           | `ConcurrentWrites` in `sequence.tsx`            | `/optimistic-locking`, `/ticket-claiming` |
| candidates waiting for votes           | a ring of `Node` with timers, `Flows` on arcs   | `/leader-election`                        |
| logs that have to agree                | `System`, a row of `Tile` for each log, `Flows` | `/consensus`                              |
| copies that merge after a change       | two `System` with `Flows` both ways             | `/conflict-free-replicated-data-types`    |
| two-phase commit and row locks         | `System`, `Flows` and a `Bar` for each lock     | `/distributed-transactions`               |
| news spreading from peer to peer       | small `System`, `Flows`, a count over time      | `/gossip-protocols`                       |
| a timer between heartbeats             | `System`, `Flows`, a graph with `Levels`        | `/failure-detectors`                      |
| a model asking a program for a result  | `System`, `Flows`, a transcript on a `Screen`   | `/llm-tool-calling`                       |
| how a search gets to its row           | two trees of pages, with `Flows`                | `/database-indexing`                      |
| many servers that copy each other      | small `System`, `Tile`, `Flows` with `trace`    | `/the-big-database-at-work`               |
| what a program did, written down       | `System` with rows of code, `Flows`             | `/durable-execution`                      |
| places that are far from each other    | `System` on a map, `Flows`                      | `/multi-region-data`                      |
| a screen that shows another machine    | `Screen`, `Row`, `Flows` in both directions     | `/remote-workspace`                       |
| calls and their spans on a trace       | `roundTrip`, `Flows`, `Ruler`, `Bar`            | `/fanout`, `/n-plus-one-sql-query`        |
| what is in memory, and what is on disk | `Board`, `Memory`, `Drive`                      | `/commit-log`                             |

- **Only what the lesson needs.** Memory, drives and processors are only for a lesson about
  memory and disk, as in `/commit-log` and the last two pictures of
  `/the-big-database-at-work`. Anywhere else they are decoration, and hide the parts that
  matter. `Node` is in `nodes.tsx`, and most of the rest is in `server.tsx`.
- **A service looks like what it is for.** `System` in `systems.tsx` gives a database, a
  queue, a lake, a cache, search, a model and a program of your own each their own shape, icon and
  color. `Connector` is a small program on a path. Use `work="app"` for an
  application that sends requests and receives replies. Keep color on the
  outline and ground so the orange event stands out.
- **One kind of line.** `Wire` goes from border to border, and its arrow ends there. A line
  leaves a queue in the middle of its open end, which `mouthOf` finds. Where one service
  feeds several, all the ways begin at that point, and `curveOf` makes them part smoothly,
  like a fork. `fallOf` does it from top to bottom, and `bendOf` makes a corner round.
- **Something moves only where something travels:** a write, an event, a request. Where the
  lesson is a shape or a state, nothing flies. The line that is used fills with orange, as in
  `/sharding-versus-partitioning`, or a row changes, as in `/connection-pooling`.
- **An event moves like one thing.** `Flows` draws the lines and the events on them. An event
  is small as it comes out, goes in at the border of the next service, and brings its tail in
  after it. A list makes room for it just before, and its line is written then, from the left,
  with `Part`. Several services that read the same event get it at the same time. With
  `trace` the line stays orange behind it, to show how far something has come.
  When a trace and a drawing show the same call, give them one clock. Pass
  the span's start and end to `roundTrip` in `systems.tsx`. Use its two lines
  in `Flows` to carry the request and reply. A result counts when it arrives.
  For a sequence diagram, `signal` describes one horizontal message between two
  lifelines. Give it the position from `eventAt(elapsed, ms)`. At 1 the message
  arrives and the receiver can act. At 2 the tail has disappeared.
- **What has worked gets a green check mark.** `Check` in `screen.tsx` comes at the moment
  when it is done. In a row that gets a red box, make it `small`, or the box cuts it.
- **One step at a time.** `useServer` runs them in order. `type` and `print` write in the
  session, `send` moves something along its way, and `look` puts the red box around one
  place, with one short sentence. A reader has to read it and find the box before the next.
- **Put the red box around what the sentence names.** With `Flows`, use `Spots`.
  Mark the source, let the box disappear while the message travels, then mark
  the result at the destination. `lineOf` and `close` give the box of a line,
  and `roomy` rows leave space for it. The box reaches 8 pixels beyond what it is
  around, and 5 with `close`, so the next words have to be further away than that. Where
  rows are too close together, as in `/database-indexing`, put it around the whole page
  and let the row change its color.
- **It starts with its end.** The server renders a finished moment that makes sense alone,
  and `Stage` usually plays the steps once, when the reader reaches the picture.
  With reduced motion the reader sees the outcome of each choice right away.
- **A stream keeps its place.** In `/change-data-capture`, `Stage` gets a
  `stream` callback. It starts the clock when at least half the figure is in
  view. It pauses the clock when the reader scrolls away or hides the tab.
  With reduced motion it shows one complete change. Keep the description
  useful without announcing every new row to a screen reader.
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
