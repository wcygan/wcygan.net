import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { IdentityCard } from "~/components/IdentityCard";
import { installCodeCopy } from "~/lib/code-copy";
import appStyles from "~/styles/app.css?url";

const styleLinks = [
  { rel: "stylesheet", href: appStyles },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous" as const,
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,100..900;1,100..900&display=swap",
  },
];

export const Route = createRootRoute({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      {
        name: "description",
        content:
          "Will Cygan is a software engineer writing about databases, distributed systems, and software development.",
      },
    ],
    links: [
      { rel: "icon", href: "/favicon.ico" },
      // The film on the home page brings its own styles, and must not wait.
      ...(matches.some(({ routeId }) => (routeId as string) === "/")
        ? []
        : styleLinks),
      {
        rel: "alternate",
        type: "application/rss+xml",
        title: "Will Cygan RSS Feed",
        href: "/rss.xml",
      },
      {
        rel: "webmention",
        href: "https://webmention.io/wcygan.net/webmention",
      },
      { rel: "pingback", href: "https://webmention.io/wcygan.net/xmlrpc" },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  const location = useLocation();
  const isWritingPage = location.pathname.replace(/\/$/, "") === "/writing";

  useEffect(() => installCodeCopy(), []);

  if (location.pathname === "/") {
    return (
      <html lang="en">
        <head>
          <HeadContent />
        </head>
        <body>
          <Outlet />
          <Scripts />
        </body>
      </html>
    );
  }

  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <div className="site-shell min-h-screen">
          <div className="container site-container">
            {isWritingPage ? (
              <>
                {/* The canvas of the wordmark reaches over it. */}
                <a className="post-back-link relative z-10" href="/">
                  ← Home
                </a>
                <IdentityCard variant="full" />
              </>
            ) : null}

            <main
              id="main-content"
              tabIndex={-1}
              className={
                isWritingPage
                  ? "main-section home-main-section"
                  : "main-section"
              }
            >
              <Outlet />
            </main>

            <SiteFooter />
          </div>
        </div>
        <Scripts />
      </body>
    </html>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <a
        href="https://xn--sr8hvo.ws/previous"
        aria-label="Previous site in the IndieWeb Webring"
      >
        ←
      </a>{" "}
      An <a href="https://xn--sr8hvo.ws">IndieWeb Webring</a> 🕸💍{" "}
      <a
        href="https://xn--sr8hvo.ws/next"
        aria-label="Next site in the IndieWeb Webring"
      >
        →
      </a>
    </footer>
  );
}
