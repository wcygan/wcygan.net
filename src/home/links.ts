import github from "./icons/github.webp";
import linkedin from "./icons/linkedin.webp";
import projects from "./icons/projects.webp";
import resume from "./icons/resume.webp";
import writing from "./icons/writing.webp";
import { socials } from "~/lib/socials";

/** The 3D icons. Each moves in its own way. */
export type IconId = "github" | "linkedin" | "projects" | "writing" | "resume";

interface HomeLink {
  icon: IconId;
  label: string;
  href: string;
  /** The first moment of the moving icon, shown until that one is ready. */
  still: string;
  /** For pages that open in a tab of their own. */
  rel?: string;
}

export const HOME_LINKS: readonly HomeLink[] = [
  {
    icon: "github",
    label: "GitHub",
    href: socials.github,
    still: github,
    rel: "noopener noreferrer me",
  },
  {
    icon: "linkedin",
    label: "LinkedIn",
    href: socials.linkedin,
    still: linkedin,
    rel: "noopener noreferrer me",
  },
  {
    icon: "projects",
    label: "Projects",
    href: "https://nu-sync.net/",
    still: projects,
    rel: "noopener noreferrer",
  },
  // The slash saves a redirect: Cloudflare serves the page at this address.
  { icon: "writing", label: "Writing", href: "/writing/", still: writing },
  {
    icon: "resume",
    label: "Résumé",
    href: "/will_cygan_resume.pdf",
    still: resume,
    rel: "noopener noreferrer",
  },
];
