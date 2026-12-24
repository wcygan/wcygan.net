declare module "virtual:blog-post-index" {
  export const posts: import("~/lib/types").Post[];
}

declare module "virtual:home-film" {
  /** The address of the film's own code, and behind it of all that it can't run without. */
  export const film: string[];
  /** The same for the rest of the page. Empty while developing. */
  export const page: string[];
  /** The address of the code that the film's workers run. */
  export const worker: string;
}
