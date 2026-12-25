import type { Plugin } from "vite";

/**
 * Serves the shapes of the posts' models in development. Nitro answers every
 * fetch() itself, but only Vite knows these files. It leaves requests for
 * pictures to Vite, so they are asked for as pictures.
 */
export function modelPlugin(): Plugin {
  return {
    name: "wcygan-models",
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (request.url?.split("?")[0]?.endsWith(".model.bin"))
          request.headers["sec-fetch-dest"] = "image";
        next();
      });
    },
  };
}
