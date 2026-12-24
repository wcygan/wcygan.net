declare module "virtual:blog-post-index" {
  export const posts: import("~/lib/types").Post[];
}

declare module "virtual:home-film" {
  /** Addresses of the film's own code, and of all that it needs to run. */
  export const scene: string[];
  /** The address of the code that its workers run. */
  export const worker: string;
}
