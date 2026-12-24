import { expect, it } from "vitest";
import { filmFirst } from "./home-film-html";

const START = 'import("/assets/index-1a.js")';
const page = (start: string, first = "window.bayPage=load") =>
  `<link rel="modulepreload" href="/assets/index-1a.js"/><script>${first}</script><main></main><script type="module" async="">${start}</script>`;

it("leaves it to the film when the page's own code runs", () => {
  expect(filmFirst(page(START))).toBe(
    '<script>window.bayPage=load</script><main></main><script type="module" async=""></script>',
  );
});

it("fails when the framework starts the page in a way it doesn't know", () => {
  expect(() => filmFirst(page('start("/assets/index-1a.js")'))).toThrow(
    "in an unknown way",
  );
  expect(() => filmFirst(page(START) + page(START))).toThrow(
    "in an unknown way",
  );
});

it("fails when nothing would run the page's own code", () => {
  expect(() => filmFirst(page(START, ""))).toThrow("Nothing starts");
});
