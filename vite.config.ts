import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import mdx from "@mdx-js/rollup";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import remarkGfm from "remark-gfm";
import rehypeShiki from "@shikijs/rehype";
import type { ShikiTransformer } from "shiki";
import {
  blogPostIndexPlugin,
  readBlogPosts,
} from "./scripts/blog-post-index-plugin";
import { homeFilmPlugin } from "./scripts/home-film-plugin";
import { modelPlugin } from "./scripts/model-plugin";
import { siteMetadataPlugin } from "./scripts/site-metadata-plugin";
import { postReloadPlugin } from "./scripts/post-reload-plugin";
import { recmaPostToc, remarkPostToc } from "./scripts/remark-post-toc";
import { idleToesTheme } from "./src/lib/syntax/idle-toes-theme";
import { followLines } from "./src/pieces/code";

const devCacheKey = process.env.PORT || process.pid;

export default defineConfig(({ command }) => ({
  // Concurrent previews and builds must not replace a running server's optimized
  // dependencies. Portless supplies a distinct PORT; bare Vite runs use their PID.
  cacheDir:
    command === "serve"
      ? `node_modules/.vite/dev-${devCacheKey}`
      : "node_modules/.vite/build",
  optimizeDeps: {
    esbuildOptions: {
      // Vite's browser hash omits cacheDir. Include its identity in the hashed
      // optimizer options so cached dependencies cannot import an older dev
      // server's React while React DOM loads from the current cache directory.
      define: {
        __WCYGAN_DEV_CACHE_KEY__: JSON.stringify(devCacheKey),
      },
    },
  },
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 3000,
    host: process.env.HOST || "localhost",
  },
  preview: {
    host: "127.0.0.1",
  },
  css: {
    postcss: "./postcss.config.js",
  },
  plugins: [
    blogPostIndexPlugin(),
    homeFilmPlugin(),
    modelPlugin(),
    mdx({
      remarkPlugins: [
        remarkFrontmatter,
        remarkMdxFrontmatter,
        remarkGfm,
        remarkPostToc,
      ],
      recmaPlugins: [recmaPostToc],
      rehypePlugins: [
        [
          rehypeShiki,
          {
            theme: idleToesTheme,
            tabindex: false,
            langs: [
              "javascript",
              "typescript",
              "tsx",
              "json",
              "bash",
              "markdown",
              "mdx",
              "html",
              "css",
              "rust",
              "go",
              "java",
              "python",
              "sql",
              "diff",
              "yaml",
            ],
            transformers: [
              followLines(),
              {
                name: "add-code-copy-button",
                code(node) {
                  node.properties.tabIndex = 0;
                },
                pre(node) {
                  node.properties["data-language"] = this.options.lang;
                  node.children.push({
                    type: "element",
                    tagName: "button",
                    properties: {
                      type: "button",
                      "data-code-copy": "",
                      "data-copy-state": "idle",
                      "data-copy-label": "idle",
                      "aria-label": "Copy code",
                    },
                    children: [
                      ["idle", "Copy"],
                      ["copied", "Copied"],
                      ["error", "Retry copy"],
                    ].map(([label, text]) => ({
                      type: "element" as const,
                      tagName: "span",
                      properties: {
                        className: ["code-copy-label"],
                        "data-label": label,
                        "aria-hidden": "true",
                      },
                      children: [{ type: "text" as const, value: text }],
                    })),
                  });
                  node.children.push({
                    type: "element",
                    tagName: "span",
                    properties: {
                      className: ["sr-only"],
                      "data-code-copy-status": "",
                      role: "status",
                      "aria-live": "polite",
                      "aria-atomic": "true",
                    },
                    children: [],
                  });
                },
              } satisfies ShikiTransformer,
            ],
          },
        ],
        // Add target="_blank" to external links
        () => (tree: any) => {
          (function traverse(node: any) {
            if (
              node.type === "element" &&
              node.tagName === "a" &&
              node.properties?.href?.startsWith("http")
            ) {
              node.properties.target = "_blank";
              node.properties.rel = "noopener noreferrer";
            }
            if (node.children) {
              node.children.forEach(traverse);
            }
          })(tree);
        },
      ],
    }),
    tanstackStart({
      srcDirectory: "src",
      pages: [
        { path: "/" },
        { path: "/writing" },
        ...readBlogPosts(
          fileURLToPath(new URL("./src/posts", import.meta.url)),
          false,
        ).map((post) => ({
          path: `/${post.slug}`,
          ...(post.unlisted ? { sitemap: { exclude: true } } : {}),
        })),
      ],
      prerender: {
        enabled: true,
        crawlLinks: true,
        autoSubfolderIndex: true,
        failOnError: true,
        // Don't re-render static assets (e.g. PDFs) the crawler discovers —
        // Nitro copies them from public/ verbatim, and running them through
        // the HTML prerenderer corrupts binary bytes via UTF-8 decoding.
        filter: ({ path }) => !/\.[a-z0-9]+$/i.test(path),
      },
    }),
    react(),
    nitro({ preset: "bun" }),
    siteMetadataPlugin(),
    postReloadPlugin(),
  ],
  resolve: {
    alias: [
      ...(command === "serve"
        ? [
            {
              find: "~/lib/services/draft-post-modules",
              replacement: new URL(
                "./src/lib/services/draft-post-modules.dev.ts",
                import.meta.url,
              ).pathname,
            },
          ]
        : []),
      { find: "~", replacement: new URL("./src", import.meta.url).pathname },
      { find: /^mermaid$/, replacement: "mermaid/dist/mermaid.esm.min.mjs" },
    ],
  },
  ssr: {
    noExternal: [],
    external: ["mermaid"],
  },
  build: {
    chunkSizeWarningLimit: 600,
  },
}));
