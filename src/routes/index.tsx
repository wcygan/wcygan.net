import { createFileRoute, redirect } from "@tanstack/react-router";
import { HomePage } from "~/home/HomePage";
import { SITE_DESCRIPTION, SITE_URL } from "~/lib/sitemap/generators";

const TITLE = "Will Cygan - Software Engineer";
const PICTURE = `${SITE_URL}/home/share.jpg`;

export const Route = createFileRoute("/")({
  // The film's head start is in the HTML, and it doesn't share the styles of the
  // other pages. So a link on one of those loads this page as a new document.
  // The build has no window, and a page from the build doesn't run this again.
  beforeLoad: () => {
    if (typeof window !== "undefined")
      throw redirect({ href: "/", reloadDocument: true });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", content: "#98919c" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:title", content: "Will Cygan" },
      { property: "og:description", content: SITE_DESCRIPTION },
      { property: "og:image", content: PICTURE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "A motorboat crossing Williams Bay on a summer evening",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});
