---
name: new-post
description: Scaffold a new MDX blog post for wcygan.net. Creates `src/posts/<slug>.mdx` with correct frontmatter, and a drawing beside it when the post has one. Use when the user asks to "add a blog post", "new post", "write a post", or similar.
---

# new-post

Read `src/pieces/README.md` first. It has the parts of a post and the rules for
its drawings. The posts to compare with are `leader-election` and
`the-big-database-at-work`: short, about one thing, and drawn.

## What to ask for

1. **Title**, such as `Really Good Software`.
2. **Idea**: the one thing the post says, in one or two short sentences. If the
   author can't say it yet, help them find it before writing the rest.
3. **Description**: a sentence-case fragment of at most eight words, with no
   period. The writing list, the feed and search results show it. It adds an
   angle instead of repeating the title.
4. **Tags**, such as `Programming, CLI, Productivity`.

The slug is the title in lowercase, with `-` for spaces and no punctuation. The
date is today, where the author is, written like `November 1, 2025`.

## What to write

- `src/posts/<slug>.mdx`, from [`templates/post.mdx`](templates/post.mdx).
- `src/posts/<slug>.tsx`, if the post has a drawing. Export each drawing, and
  nothing else.

The title is the page's `h1`, so the first heading in the text is a `##`. Never
invent experience, numbers or opinions for the author. Leave a TODO where
something is missing.

The route, the writing list, the feed and the sitemap find the post by themselves.

## Check it

```bash
bunx vitest run src/posts
```

Then open `/<slug>` on a desktop and on a phone, and use every control.
