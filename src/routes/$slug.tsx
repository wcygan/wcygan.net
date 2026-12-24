import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import { TableOfContents } from "~/components/TableOfContents";
import {
  clearArticleGraphicMarkers,
  markArticleGraphics,
  shouldInspectArticleGraphics,
} from "~/lib/article-graphics";
import { draftPostModules } from "~/lib/services/draft-post-modules";
import { getPostBySlug } from "~/lib/services/blog";
import type { LazyMdxModule, MdxModule } from "~/lib/services/post-modules";
import { slugFromPostFilepath } from "~/lib/services/post-paths";
import { isStaticAssetSlug } from "~/lib/routing/static-asset-guard";
import {
  shouldShowTableOfContents,
  type TableOfContentsItem,
} from "~/lib/table-of-contents";
import { toDisplayDate, toIsoDate } from "~/lib/utils/formatDate";
import { SITE_URL } from "~/lib/sitemap/generators";

const mdxModules = import.meta.glob<MdxModule>([
  "/src/posts/*.mdx",
  "!/src/posts/*.draft.mdx",
]);
const postModules: Record<string, LazyMdxModule> = {
  ...mdxModules,
  ...draftPostModules,
};
const postModulePromises = new Map<string, Promise<MdxModule>>();
function loadPostModule(moduleKey: string): Promise<MdxModule> {
  let promise = postModulePromises.get(moduleKey);
  if (!promise) {
    promise = postModules[moduleKey]();
    postModulePromises.set(moduleKey, promise);
  }
  return promise;
}

function PostContent({ moduleKey }: { moduleKey: string }) {
  const Content = use(loadPostModule(moduleKey)).default;
  return <Content />;
}
const postModuleKeyBySlug = new Map(
  Object.keys(postModules).map((key) => [slugFromPostFilepath(key), key]),
);
const POST_TITLE_TOC_ID_PREFIX = "post-title";
const EMPTY_TOC: readonly TableOfContentsItem[] = [];

function useActiveTocId(items: readonly TableOfContentsItem[]): string {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");

  useEffect(() => {
    if (!shouldShowTableOfContents(items)) {
      setActiveId("");
      return;
    }

    const headings = items
      .map((item) => ({
        id: item.id,
        element: document.getElementById(item.id),
      }))
      .filter(
        (heading): heading is { id: string; element: HTMLElement } =>
          heading.element instanceof HTMLElement,
      );

    if (headings.length === 0) {
      setActiveId("");
      return;
    }

    let animationFrame = 0;

    const updateActiveHeading = () => {
      animationFrame = 0;
      const documentHeight = document.documentElement.scrollHeight;
      const canScroll = documentHeight > window.innerHeight + 2;
      const isAtPageTop = window.scrollY <= 8;
      const isAtPageBottom =
        canScroll && window.scrollY + window.innerHeight >= documentHeight - 8;
      const readingLine = Math.min(window.innerHeight * 0.3, 220);
      let nextActiveId = isAtPageTop
        ? headings[0].id
        : isAtPageBottom
          ? headings[headings.length - 1].id
          : headings[0].id;

      if (!isAtPageTop && !isAtPageBottom) {
        for (const heading of headings) {
          if (heading.element.getBoundingClientRect().top <= readingLine) {
            nextActiveId = heading.id;
          } else {
            break;
          }
        }
      }

      setActiveId((currentId) =>
        currentId === nextActiveId ? currentId : nextActiveId,
      );
    };

    const scheduleUpdate = () => {
      if (animationFrame !== 0) {
        return;
      }

      animationFrame = window.requestAnimationFrame(updateActiveHeading);
    };

    updateActiveHeading();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);

    return () => {
      if (animationFrame !== 0) {
        window.cancelAnimationFrame(animationFrame);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [items]);

  return activeId;
}

export const Route = createFileRoute("/$slug")({
  beforeLoad: ({ params }) => {
    if (isStaticAssetSlug(params.slug)) {
      throw notFound();
    }
  },
  loader: ({ params }) => {
    // Only return serializable data from the loader
    const post = getPostBySlug(params.slug);
    if (!post) {
      throw notFound();
    }
    const moduleKey = postModuleKeyBySlug.get(params.slug);
    if (!moduleKey) {
      throw notFound();
    }
    return {
      meta: {
        title: post.title,
        date: post.date,
        description: post.description,
        image: post.image,
        imageAlt: post.imageAlt,
        imageCaption: post.imageCaption,
        tags: post.tags,
        unlisted: post.unlisted,
        interviewQuestion: post.interviewQuestion,
        readingTime: post.readingTime ?? 1,
      },
      moduleKey,
      slug: params.slug,
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.meta?.title ?? "Post"} - Will Cygan` },
      ...(loaderData?.meta?.unlisted
        ? [{ name: "robots", content: "noindex, nofollow" }]
        : []),
      {
        name: "description",
        content: loaderData?.meta?.description ?? "",
      },
      ...(loaderData?.meta?.image
        ? [
            {
              property: "og:image",
              content: new URL(loaderData.meta.image, SITE_URL).href,
            },
          ]
        : []),
    ],
  }),
  component: BlogPostPage,
});

function WritingLink() {
  const navigate = Route.useNavigate();

  return (
    <Link
      className="post-back-link"
      to="/writing"
      hash="writing"
      hashScrollIntoView={false}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey
        ) {
          return;
        }

        event.preventDefault();
        void navigate({
          to: "/writing",
          hash: "writing",
          hashScrollIntoView: false,
        }).then(() => {
          const writing = document.getElementById("writing");
          writing?.scrollIntoView({ behavior: "instant" });
          writing?.focus({ preventScroll: true });
        });
      }}
    >
      ← Writing
    </Link>
  );
}

function BlogPostPage() {
  const { meta, moduleKey, slug } = Route.useLoaderData();
  const [postModule, setPostModule] = useState<MdxModule | null>(null);
  const postContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isCurrent = true;
    setPostModule(null);
    loadPostModule(moduleKey).then((mod) => {
      if (isCurrent) setPostModule(mod);
    });

    return () => {
      isCurrent = false;
    };
  }, [moduleKey]);

  const Content = postModule?.default ?? null;
  const toc = postModule?.toc ?? EMPTY_TOC;
  const isInterviewProblem = meta.interviewQuestion === true;
  const postTitleTocId = `${POST_TITLE_TOC_ID_PREFIX}-${slug}`;
  const tocWithTitle = useMemo<TableOfContentsItem[]>(
    () => [
      {
        id: postTitleTocId,
        title: meta.title,
        depth: 2,
      },
      ...toc,
    ],
    [meta.title, postTitleTocId, toc],
  );
  const showToc =
    !isInterviewProblem && shouldShowTableOfContents(tocWithTitle);
  const activeTocId = useActiveTocId(
    isInterviewProblem ? EMPTY_TOC : tocWithTitle,
  );

  useEffect(() => {
    const postContent = postContentRef.current;
    if (!postContent) {
      return;
    }

    markArticleGraphics(postContent, slug);
    postContent.toggleAttribute(
      "data-inspect-graphics",
      shouldInspectArticleGraphics(window.location.search),
    );

    return () => clearArticleGraphicMarkers(postContent);
  }, [Content, slug]);

  return (
    <div className={showToc ? "post-shell post-shell-with-toc" : "post-shell"}>
      <article className="blog-post h-entry">
        <WritingLink />
        <h1
          id={postTitleTocId}
          className={
            isInterviewProblem ? "sr-only p-name" : "post-title p-name"
          }
        >
          <Link to="/$slug" params={{ slug }} className="post-permalink">
            {meta.title}
          </Link>
        </h1>
        {!isInterviewProblem ? (
          <p className="post-footnote">
            <time className="dt-published" dateTime={toIsoDate(meta.date)}>
              {toDisplayDate(meta.date)}
            </time>
          </p>
        ) : null}

        {meta.image ? (
          <figure className="post-hero-image">
            <img src={meta.image} alt={meta.imageAlt ?? meta.title} />
            {meta.imageCaption ? (
              <figcaption>{meta.imageCaption}</figcaption>
            ) : null}
          </figure>
        ) : null}
        <div
          ref={postContentRef}
          className="post-content e-content"
          data-interview-question={isInterviewProblem ? "" : undefined}
        >
          <Suspense fallback={<p>Loading...</p>}>
            <PostContent moduleKey={moduleKey} />
          </Suspense>
        </div>

        <nav className="post-navigation" aria-label="Article navigation">
          <WritingLink />
        </nav>
      </article>

      {showToc ? (
        <aside className="post-toc-desktop">
          <TableOfContents activeId={activeTocId} items={tocWithTitle} />
        </aside>
      ) : null}
    </div>
  );
}
