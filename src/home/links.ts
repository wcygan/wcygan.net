import { socials } from "~/lib/socials";

/** The 3D icons. Each moves in its own way. */
export type IconId = "github" | "linkedin" | "projects" | "writing" | "resume";

interface HomeLink {
  icon: IconId;
  label: string;
  href: string;
  /** For pages that open in a tab of their own. */
  rel?: string;
}

/** `icons/stills.avif` has their icons in the same order. `scripts/icon-stills.ts` makes it. */
export const HOME_LINKS: readonly HomeLink[] = [
  {
    icon: "github",
    label: "GitHub",
    href: socials.github,
    rel: "noopener noreferrer me",
  },
  {
    icon: "linkedin",
    label: "LinkedIn",
    href: socials.linkedin,
    rel: "noopener noreferrer me",
  },
  {
    icon: "projects",
    label: "Projects",
    href: "https://nu-sync.net/",
    rel: "noopener noreferrer",
  },
  // The slash saves a redirect: Cloudflare serves the page at this address.
  { icon: "writing", label: "Writing", href: "/writing/" },
  {
    icon: "resume",
    label: "Résumé",
    href: "/will_cygan_resume.pdf",
    rel: "noopener noreferrer",
  },
];
