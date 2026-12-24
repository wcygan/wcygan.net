/** The bay's land and water, read from the packed file, for tests that need no picture. */
import { readFile } from "node:fs/promises";
import { BEGINNINGS, beginning } from "../openings";
import { unbind } from "../pack/bay";
import { ReadBook } from "../pack/book";
import * as pack from "../pack/land";
import { Lake } from "../scene/lake";
import { Waters, survey } from "../scene/places";
import { makeFleet } from "../scene/traffic";

/** Every commit runs these tests, so they usually follow only a few visits. FILM=all follows all of them. */
export const visits = (all: number, few: number) =>
  process.env.FILM === "all" ? all : few;

export const file = async (name: string) =>
  new Uint8Array(await readFile(new URL(`../files/${name}`, import.meta.url)));
/** The parts of the film's first file. */
export const bay = unbind(await file("bay.bin"));
export const land = pack.land(new ReadBook(bay.land));
export const lake = new Lake(land.shoreNear, land.shoreFar);
export const waters = new Waters(survey(lake, land));

/** The boats of one visit as its first picture shows them, the way `build` in src/scene/index.ts sets them out. */
export function visit(seed: number, first = seed % BEGINNINGS) {
  const { opening, boats } = beginning(first),
    fleet = makeFleet(land, waters, opening, boats);
  for (let i = 1; i <= 160; i++) fleet.step(-8 + i / 20, 1 / 20, () => 0);
  fleet.depart(0, seed);
  return { opening, fleet };
}
