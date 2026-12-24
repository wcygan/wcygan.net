import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readBlogPosts } from "./blog-post-index-plugin";

export async function verifyPrerenderedPages(
  outputDirectory: string,
  posts: readonly { slug: string }[],
) {
  const home = await readFile(join(outputDirectory, "index.html"), "utf8");
  assert(
    home.includes("<title>Will Cygan - Software Engineer</title>"),
    "Prerendered homepage does not belong to wcygan.net",
  );
  // The film's scripts name its files. The two builds must agree on the names.
  for (const file of new Set(home.match(/\/assets\/[\w.-]+/g))) {
    await access(join(outputDirectory, file)).catch(() =>
      assert.fail(`Prerendered homepage asks for ${file}, which is missing`),
    );
  }
  assert(
    !home.includes('rel="modulepreload"') &&
      !/<script type="module"[^>]*>[^<]/.test(home),
    "The home page's own code goes before the film",
  );
  const writing = await readFile(
    join(outputDirectory, "writing/index.html"),
    "utf8",
  );
  assert(
    writing.includes('id="writing"'),
    "Prerendered /writing is missing its list of articles",
  );

  for (const { slug } of posts) {
    const html = await readFile(
      join(outputDirectory, slug, "index.html"),
      "utf8",
    );
    assert(
      html.includes(`id="post-title-${slug}"`),
      `Prerendered /${slug} is missing its article title`,
    );
  }
}

export async function verifyProductionPrerender() {
  const posts = readBlogPosts(
    fileURLToPath(new URL("../src/posts", import.meta.url)),
    false,
  );
  await verifyPrerenderedPages(
    fileURLToPath(new URL("../.output/public", import.meta.url)),
    posts,
  );
  console.log(
    `[prerender] Verified homepage, /writing and ${posts.length} articles`,
  );
}

if (import.meta.main) await verifyProductionPrerender();
