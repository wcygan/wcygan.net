/**
 * Every kind of picture the site uses, taken from a real post. To make a new
 * one, find the closest here, copy its scene, and change what it says.
 */
import type { Scene } from "../scene";
import type { View } from "../tokens";
import * as amounts from "./amounts";
import * as compare from "./compare";
import * as links from "./links";
import * as order from "./order";
import * as places from "./places";

export interface Example {
  /** What kind of picture it is. */
  name: string;
  /** "Use it when…" */
  when: string;
  /** The post it comes from. */
  post: string;
  /** What it says, for readers who cannot see it. */
  label: string;
  scene: Scene | readonly Scene[];
  view?: View;
  /** The widest a record may be, in pixels. */
  largest?: number;
}

export const inOrder = {
  log: {
    name: "One list",
    when: "a list grows at one end and part of it matters",
    post: "The Commit Log",
    label:
      "A log with six records. Records 1 to 3 are already in the data file. Records 4 to 6 are only in the log, so after a crash the database replays them.",
    scene: order.log,
  },
  copies: {
    name: "The same list, several times",
    when: "several machines should agree",
    post: "Consensus",
    label:
      "Machines A and B have stored records 1 to 4. Machine C has stored records 1 to 3 and not record 4 yet.",
    scene: order.copies,
  },
  readers: {
    name: "Places in one list",
    when: "everyone reads the same list at their own pace",
    post: "Change Data Capture",
    label:
      "One list of changes, oldest first. Search has read as far as an earlier change, and the cache has read further.",
    scene: order.readers,
  },
  resume: {
    name: "What is written down",
    when: "work stops halfway and carries on",
    post: "Durable Execution",
    label:
      "A page with three steps. Worker 1 charged the card and set up the subscription, checked both off, and crashed. Worker 2 reads the page and carries on with sending the receipt.",
    scene: order.resume,
  },
  timeline: {
    name: "A timeline",
    when: "the time between events is the point",
    post: "Failure Detectors",
    label:
      "Heartbeats arrive on time, then stop. After 300 milliseconds without one, the machine is suspected.",
    scene: order.timeline,
  },
  busy: {
    name: "Who is busy",
    when: "workers take time and something has to wait",
    post: "Connection Pooling",
    label:
      "Four connections are each busy for 30 seconds. The next request arrives at 10 seconds and waits 20 seconds for a free one.",
    scene: order.busy,
  },
  talk: {
    name: "A conversation",
    when: "programs take turns",
    post: "LLM Tool Calling",
    label:
      "Your code sends the model a question. The model asks for a directory listing. Your code runs the tool, sends the three file names back, and the model answers in words.",
    scene: order.talk,
  },
  promise: {
    name: "Moments",
    when: "one thing changes at each step",
    post: "Distributed Transactions",
    label:
      "Both databases said yes, so the machine above them says commit. A changes from 800 to 750 and B changes from 300 to 350.",
    scene: order.promise,
  },
} satisfies Record<string, Example>;

export const connected = {
  route: {
    name: "A route",
    when: "one request passes through several machines",
    post: "Kubernetes in the Basement",
    label:
      "A request goes from the browser through Cloudflare and a tunnel to Envoy, and then to the echo service. The last two run at home.",
    scene: links.route,
  },
  routes: {
    name: "Two ways to one place",
    when: "different paths end at the same thing",
    post: "Remote Workspace",
    label:
      "Two ways to reach one session: ChatGPT through OpenAI and Dot, or Rex through Tailscale and the Rex server.",
    scene: links.routes,
  },
  spread: {
    name: "One leads to many",
    when: "each thing causes several more",
    post: "Fanout",
    label: "Service A calls B and C. B calls D and E, and C calls F and G.",
    scene: links.spread,
  },
  lookup: {
    name: "A lookup",
    when: "a few steps lead to one row among many",
    post: "Database Indexing",
    label:
      "A page with the keys 4 and 7 points at three pages of rows. The line to the last page leads to row 9, Zoe.",
    scene: links.lookup,
  },
  cycle: {
    name: "A loop",
    when: "the same steps repeat",
    post: "Reconciliation",
    label:
      "Compare the data, list what differs, repair only those, wait an hour, and start again.",
    scene: links.cycle,
  },
  states: {
    name: "States",
    when: "one thing can be in one place at a time",
    post: "Mermaid Diagrams",
    label:
      "An order goes from pending to processing, shipped and delivered. It can be cancelled while pending or refunded while processing. This one is processing.",
    scene: links.states,
  },
  stuck: {
    name: "Something is gone",
    when: "others wait for a thing that does not answer",
    post: "Distributed Transactions",
    label:
      "The machine that asked is gone. Databases A and B both said yes, so each one waits with its row locked.",
    scene: links.stuck,
  },
  branches: {
    name: "Branches",
    when: "histories split and join",
    post: "Mermaid Diagrams",
    label:
      "Develop leaves main, feature leaves develop for two commits, and both are merged back before the release.",
    scene: links.branches,
  },
  tables: {
    name: "Tables and keys",
    when: "rows point at rows in other tables",
    post: "Mermaid Diagrams",
    label:
      "A post's user_id is 4, which is the id of user Ava. A comment's post_id is 17, which is the id of that post.",
    scene: links.tables,
  },
  regions: {
    name: "What is inside what",
    when: "place matters more than order",
    post: "The Big Database at Work",
    label:
      "Three regions. Each has one primary database, P, and two replicas of it, R.",
    scene: links.regions,
  },
} satisfies Record<string, Example>;

export const counted = {
  votes: {
    name: "More than half",
    when: "only one side can have most of them",
    post: "Leader Election",
    label:
      "Five votes in a row, with a line at half. Three are for B and pass the line, so B leads. Two are for E, which is one short.",
    scene: amounts.votes,
  },
  behind: {
    name: "How far behind",
    when: "a copy has not caught up",
    post: "Replication",
    label:
      "Three databases on three tracks. The primary and replica A have come as far as write 6. Replica B is at write 3, so it is 3 writes behind.",
    scene: amounts.behind,
    view: "tilted",
  },
  multiply: {
    name: "How it multiplies",
    when: "a small number turns into a large one",
    post: "Fanout",
    label:
      "One request to service A turns into three to service B, and each of those into two queries, so the database answers six.",
    scene: amounts.multiply,
  },
  half: {
    name: "What is saved",
    when: "the missing part is the news",
    post: "Batching (LLM Inference)",
    label:
      "Two piles of coins. The same job costs eight coins, $40, now and four, $20, in a batch.",
    scene: amounts.half,
    view: "tilted",
  },
  few: {
    name: "A few among very many",
    when: "a tiny part does nearly all the work",
    post: "The Big Database at Work",
    label:
      "One page out of 152 stands far above the others. Pages like it answer 98.7 percent of page reads.",
    scene: amounts.few,
    view: "tilted",
    largest: 32,
  },
  compare: {
    name: "Amounts to compare",
    when: "exact amounts matter",
    post: "Database Indexing",
    label:
      "Rows read: a full scan 1,000,000, the state index 20,087, the product index 886, and both in one index 24.",
    scene: amounts.compare,
  },
  hours: {
    name: "An amount over time",
    when: "each period has its own total",
    post: "The Big Database at Work",
    label:
      "Reads a second for each hour of a day. They rise from about 8,000 at night to 12,000 in the afternoon.",
    scene: amounts.hours,
  },
  drop: {
    name: "A line that changes",
    when: "something happened at one moment",
    post: "Fanout",
    label:
      "Traffic out was twice the traffic in, up to 8,000 queries a second. When the fix was deployed it fell to almost nothing.",
    scene: amounts.drop,
  },
  week: {
    name: "A low and a high",
    when: "the range matters as much as the level",
    post: "Mermaid Diagrams",
    label:
      "Low and high temperatures for a week. Saturday is the hottest, from 78 to 90 degrees.",
    scene: amounts.week,
  },
  full: {
    name: "How full",
    when: "there is a limit",
    post: "The Big Database at Work",
    label:
      "Three tanks. 2 of 32 processors are busy, 100 of 238 gibibytes of memory hold cached pages, and the disk is 75 percent full.",
    scene: amounts.full,
    view: "tilted",
  },
  ratio: {
    name: "Piece by piece",
    when: "a ratio is hard to believe",
    post: "Fanout",
    label:
      "800 dots stand for 8,000 queries a second. After the fix, one dot is left.",
    scene: amounts.ratio,
  },
  whole: {
    name: "Parts of a whole",
    when: "the parts add up to everything",
    post: "Mermaid Diagrams",
    label:
      "TanStack Start 35 percent, TypeScript 25, Tailwind CSS 20, MDX 15 and tooling 5.",
    scene: amounts.whole,
  },
} satisfies Record<string, Example>;

export const located = {
  map: {
    name: "A map",
    when: "real distance matters",
    post: "Multi-Region Data",
    label:
      "A map of the United States with databases in Oregon, Texas and Virginia. A reader in Seattle is sent to Oregon.",
    scene: places.map,
    largest: 36,
  },
  near: {
    name: "Near and far",
    when: "similar things belong together",
    post: "Embeddings",
    label:
      "“A purring pet” sits close to “a sleeping cat” and “a tiny puppy”, and far from “hot chocolate” and “driving to work”.",
    scene: places.near,
  },
  priorities: {
    name: "Two questions at once",
    when: "things are sorted two ways",
    post: "Mermaid Diagrams",
    label:
      "Tasks sorted by effort and value. “Update docs” is a quick win. “Launch” and “Prototype” are big bets.",
    scene: places.priorities,
  },
  news: {
    name: "A crowd",
    when: "something spreads",
    post: "Gossip Protocols",
    label:
      "36 machines. The news starts at one of them. Each round, every machine that knows it tells one other, picked at random, and after four rounds 13 of them know.",
    scene: places.news,
    view: "tilted",
  },
  keyboard: {
    name: "A real thing",
    when: "the post is about an object",
    post: "Talking To My Computer",
    label: "A keyboard with one raised key: right Option.",
    scene: places.keyboard,
    view: "tilted",
  },
} satisfies Record<string, Example>;

export const compared = {
  trips: {
    name: "There and back",
    when: "the same job is done two ways",
    post: "N+1 Query Problem (SQL)",
    label:
      "A line goes from the app to the database and back ten times, which takes 250 milliseconds. Below it, one trip takes 35.",
    scene: compare.roundTrips,
  },
  merge: {
    name: "Two into one",
    when: "two versions are combined",
    post: "Conflict-Free Replicated Data Types",
    label:
      "Copy A has 3 and 1. Copy B has 2 and 4. Below a line, like a sum, the merged copy has the larger number in each place: 3 and 4.",
    scene: compare.merge,
  },
  race: {
    name: "First one wins",
    when: "two want the same thing",
    post: "Optimistic Locking",
    label:
      "Three versions of order 42 lie on top of each other. A and B both read version 7. A saves version 8 first, so B is refused and reads again.",
    scene: compare.race,
  },
  claim: {
    name: "One of each",
    when: "a thing can be taken only once",
    post: "Ticket Claim Service",
    label:
      "Ticket 7 is free. Two people ask for it at once. The first is told true, the second false.",
    scene: compare.claim,
  },
  split: {
    name: "Two ways to divide",
    when: "the same pieces are arranged differently",
    post: "Sharding vs. Partitioning",
    label:
      "One round database cut into three partitions, of which a query reads one. Three small databases, the shards, of which the same query reads all three.",
    scene: compare.split,
    view: "tilted",
  },
  overlap: {
    name: "What two groups share",
    when: "membership is the argument",
    post: "Consensus",
    label:
      "Of five machines, A, B and C are one majority, and C, D and E are another. C is in both.",
    scene: compare.overlap,
  },
} satisfies Record<string, Example>;

export const families: readonly {
  name: string;
  examples: Readonly<Record<string, Example>>;
}[] = [
  { name: "In order", examples: inOrder },
  { name: "Connected", examples: connected },
  { name: "Counted", examples: counted },
  { name: "In place", examples: located },
  { name: "Side by side", examples: compared },
];

/** Every example by its own name. */
export const examples: Readonly<Record<string, Example>> = Object.assign(
  {},
  ...families.map((f) => f.examples),
);
