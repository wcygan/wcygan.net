# 3D models for the posts: stopped, to be revised

Stopped on December 24, 2026. The author does not like the direction:

> they used fictional ways of depicting the stuff when instead we were looking for
> realistic technical visuals

So don't finish the toys. A next version shows the system itself: its real parts, such
as nodes, logs, pages, indexes, queues and messages, with their real names, data and
states. No sewing machines, butterflies, trains or balloons. Before building more than
one, show the author two or three rough pictures for a single post.

## What is here

- `first-sixteen.webp` and `drafts.webp`: pictures of what was built.
- `metaphors.md`: the idea behind each toy. Its "What must stay true" and "Facts and
  numbers to keep" sections were written from the posts and can be used again.
- `reports.txt`: what the builders and reviewers said.
- `drafts/`: every toy, finished or not, as text files that nothing loads, with the
  pictures and shapes that belong to them. To run one again, take `.txt` off its name and
  put it back in `src/posts`. Two are broken: the one for multi-region-data doesn't run,
  because `shelf` is not defined, and a test of batching fails, because its agent was
  stopped halfway. Leader Election has two, and `leader-election.built` is the later one.

## What the site shows now

- No post shows a toy. Every one of the 12 has a picture of the real system, and so do the
  posts that had flat drawings.
- Unused now, and kept until the author decides: `src/pieces/model`, `scripts/models` and
  `scripts/model-plugin.ts`, with its line in `vite.config.ts`. They don't depend on the
  toys: they build, draw, test and photograph any model.

## The next attempt, starting with Commit Log

`commit-log-directions.html` has three working versions. The author liked the session,
if it were more lively, and the hardware most of all. `src/posts/commit-log.tsx` joins the
two, in plain SVG. Its toy is in `drafts/`.

After a first video, the author asked for a slower pace and for red boxes around the
place to look at, and then approved it. Database Indexing is the second post, to see if
the style works twice. Both use `src/pieces/server.tsx`. If it does, the other posts
follow in small groups, each approved from a video first. A post that isn't about a
server needs its own realistic picture, not this hardware.

Then the first group used the hardware for everything, and the author said: "We don't need
to use the ram and disk imagery everywhere for example in CDC it doesn't make sense." Memory
and drives are now only in Commit Log, Database Indexing and The Big Database at Work. The
others show tables, logs, code, terminals, timelines and named services.

What PlanetScale's engineering posts do that is worth learning from:

- The SQL is beside the state it changes, as in
  [database transactions](https://planetscale.com/blog/database-transactions).
- Hardware is drawn as itself and holds real values, as in
  [processes and threads](https://planetscale.com/blog/processes-and-threads) and
  [IO devices](https://planetscale.com/blog/io-devices-and-latency).
- Positions in a log are numbers on a bar, as in
  [failover](https://planetscale.com/blog/designing-a-reliable-unplanned-failover).
- The reader causes the event, and one picture makes one point.

Their posts are often 2,000 to 4,000 words with up to 20 figures. Ours stay short.
