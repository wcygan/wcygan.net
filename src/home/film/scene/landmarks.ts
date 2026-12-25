/** Places around the lake that the Baja likes to visit, that the camera likes to have behind it, and that say their name when somebody points at them. */
import { YERKES } from "./places";

export interface Landmark {
  id: string;
  /** A place on the water in front of it, where a fast boat has some room, and how close to that counts as being there. */
  x: number;
  z: number;
  wide: number;
  /** The place itself. */
  at: readonly [x: number, z: number];
  /** Metres from which the camera still sees it well, and how much it likes to. */
  far: number;
  worth: number;
  sign?: Sign;
}
/** What it says when somebody points at it. */
interface Sign {
  name: string;
  /** One or two short sentences, true of the real place. Where they need a source, it stands above the name. */
  fact: string;
  /** Height of its middle above the lake, half its size, and how far away to look at it from, in metres. */
  high: number;
  size: number;
  from: number;
  /** Side to look from, as `turn` in `director.ts`. Without it, that is where the lake is. */
  turn?: number;
}
const place = (
  id: string,
  at: Landmark["at"],
  [x, z]: readonly [number, number],
  far = 480,
  worth = 0.6,
  sign?: Sign,
): Landmark => ({ id, x, z, wide: 60, at, far, worth, sign });

export const LANDMARKS: Landmark[] = [
  place("beach", [205, -545], [192, -430], 420, 0.7, {
    name: "Williams Bay beach",
    fact: "Sand, shade and two swim piers, at the head of the bay.",
    high: 1,
    size: 34,
    from: 44,
    turn: 0.45,
  }),
  place("village", [78, -500], [144, -420], 380, 0.5, {
    name: "Village pier",
    fact: "The public pier at the head of the bay. Bring a fishing rod.",
    high: 1.5,
    size: 14,
    from: 60,
    turn: 0.5,
  }),
  place("marina", [450, -455], [440, -350], 380, 0.4),
  place("gage", [-254, 62], [-40, 64], 420, 0.5, {
    // https://www.wisbusiness.com/?p=1310521
    name: "Pier 290",
    fact: "A restaurant since 2012, in a hall where boats used to be built and repaired.",
    high: 6,
    size: 22,
    from: 150,
  }),
  place("cedar", [763, 723], [736, 840], 480, 0.5, {
    name: "Cedar Point",
    fact: "The eastern corner of Williams Bay. The town of Lake Geneva is almost five miles away.",
    high: 8,
    size: 40,
    from: 170,
  }),
  place("conference", [-400, 1003], [-368, 1090], 420, 0.4, {
    name: "Conference Point",
    fact: "The western corner of Williams Bay, across from Cedar Point.",
    high: 5,
    size: 30,
    from: 150,
  }),
  place("yerkes", [YERKES[0], YERKES[2]], [-1392, 912], 2600, 0.5, {
    name: "Yerkes Observatory",
    fact: "Its 40-inch refractor, opened in 1897, is the largest lens telescope ever used for astronomical research.",
    high: YERKES[1] + 10,
    size: 38,
    from: 230,
    turn: 2.5,
  }),
  place("college", [-1530, 783], [-1430, 940], 480, 0.6, {
    // https://en.wikipedia.org/wiki/George_Williams_College_(Chicago)
    name: "College Camp",
    fact: "Leaders of the YMCA founded a summer training camp here in 1886.",
    high: 14,
    size: 26,
    from: 130,
  }),
  place("gordys", [-2833, 2680], [-2670, 2704], 420, 0.5, {
    // https://old.businessviewmagazine.com/?p=8019
    name: "Gordy’s",
    fact: "The Whowell family began to rent out boats here in 1955.",
    high: 4,
    size: 24,
    from: 100,
  }),
  place("fontana", [-2720, 2970], [-2580, 2890], 560, 0.7, {
    name: "Fontana Beach",
    fact: "A long stretch of sand at the western end of the lake.",
    high: 1,
    size: 60,
    from: 80,
  }),
  place("yacht club", [189, 2760], [100, 2600], 480, 0.7, {
    // https://lgyc.com/?p=54
    // https://lgyc.com/?p=133
    name: "Lake Geneva Yacht Club",
    fact: "Founded in 1874, the year of the first race for the Sheridan Prize. A Scows sail for it now.",
    high: 6,
    size: 24,
    from: 110,
  }),
  place("black point", [2181, 1662], [2000, 1540], 700, 0.8, {
    // https://www.wisconsinhistory.org/Records/Article/CS17150
    // https://en.wikipedia.org/wiki/Black_Point_(Linn,_Wisconsin)
    name: "Black Point",
    fact: "Built in 1888 as the summer cottage of a Chicago brewer. It is a museum now, and visitors come by boat.",
    high: 32,
    size: 16,
    from: 120,
  }),
  place("country club", [5612, 1436], [5800, 1240], 600, 0.4, {
    name: "Lake Geneva Country Club",
    fact: "Golf, with sails behind the greens.",
    high: 11,
    size: 34,
    from: 210,
    turn: -0.8,
  }),
  place("narrows", [5000, 745], [4890, 560], 420, 0.4, {
    // Measured in the lake's outline: about 670 metres.
    name: "The Narrows",
    fact: "Here the lake is less than half a mile wide.",
    high: 4,
    size: 30,
    from: 170,
  }),
  place("big foot", [8237, 585], [8100, 592], 520, 0.6, {
    // https://dnr.wisconsin.gov/wnrmag/2019/Winter/backCover
    // https://en.wikipedia.org/wiki/Big_Foot_Beach_State_Park
    name: "Big Foot Beach",
    fact: "A state park with 900 feet of shoreline, named after Big Foot, a leader of the Potawatomi.",
    high: 1,
    size: 50,
    from: 90,
  }),
  place("stone manor", [8472, -1135], [8300, -1190], 620, 0.9, {
    // https://theclio.com/entry/16990
    // https://en.wikipedia.org/wiki/Otto_Young
    name: "Stone Manor",
    fact: "Finished around 1901 for Otto Young. It is said to be the largest mansion ever built on the lake.",
    high: 21,
    size: 24,
    from: 130,
  }),
  place("riviera", [8263, -1974], [8100, -1900], 700, 0.9, {
    // https://en.wikipedia.org/wiki/The_Riviera_(Lake_Geneva,_Wisconsin)
    // https://atthelakemagazine.com/?p=4290
    name: "The Riviera",
    fact: "Louis Armstrong and many big bands played in the ballroom upstairs, which opened in the 1930s.",
    high: 7,
    size: 24,
    from: 105,
  }),
  place("lake geneva beach", [8134, -2048], [8060, -1960], 420, 0.5, {
    name: "Riviera Beach",
    fact: "The town’s beach, beside the Riviera.",
    high: 1,
    size: 50,
    from: 80,
  }),
  place("covenant", [7110, -1420], [7250, -1400], 560, 0.5, {
    // https://centralconf.org/wp-content/uploads/2023/01/2022_HPM-Newsletter-FINAL.pdf
    // https://www.visitlakegeneva.com/listing/covenant-harbor-bible-camp-%26-retreat-center/144/
    name: "Covenant Harbor",
    fact: "A camp since 1947, on the grounds of an old estate.",
    high: 6,
    size: 30,
    from: 130,
  }),
  place("green gables", [6162, -518], [6200, -350], 520, 0.6, {
    // https://lakegenevaestates.com/top-10-mansions-2/wrigley-estate/
    // https://atthelakemagazine.com/?p=1422
    name: "Green Gables",
    fact: "William Wrigley Jr., who made chewing gum, bought this estate in 1911.",
    high: 12,
    size: 22,
    from: 120,
  }),
  place("wychwood", [5693, -266], [5690, -70], 480, 0.4, {
    // https://atthelakemagazine.com/?p=1361
    // https://www.nps.gov/places/c-l-hutchinson-estate.htm
    name: "Wychwood",
    fact: "Frances and Charles Hutchinson made these woods a sanctuary for birds. She wrote three books about it.",
    high: 8,
    size: 22,
    from: 120,
  }),
  place("alta vista", [4153, 36], [4060, 200], 480, 0.4, {
    // https://lakegenevaestates.com/top-10-mansions-2/alta-vista/
    name: "Alta Vista",
    fact: "Built in 1919 for William Pelouze, whose company made scales.",
    high: 18,
    size: 22,
    from: 120,
  }),
  place("cisco", [2296, -266], [2330, -150], 420, 0.5),
];
/** The ones with sand and swimmers, for the button that shows the nearest. */
export const SANDY = ["beach", "fontana", "lake geneva beach", "big foot"];
