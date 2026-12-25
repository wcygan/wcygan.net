/** The book behind many of the posts. Its chapters are listed as sources. */
const BOOK =
  "https://www.oreilly.com/library/view/database-internals/9781492040330";

const TITLES = {
  9: "Failure Detection",
  10: "Leader Election",
  11: "Replication and Consistency",
  12: "Anti-Entropy and Dissemination",
  13: "Distributed Transactions",
  14: "Consensus",
} as const;

/** A chapter, as an item for `Sources`. */
export const databaseInternals = (chapter: keyof typeof TITLES) => ({
  title: `${TITLES[chapter]}, chapter ${chapter}`,
  href: `${BOOK}/ch${String(chapter).padStart(2, "0")}.html`,
  from: "Database Internals, by Alex Petrov",
  cover: "/database-internals/database-internals-cover.png",
});
