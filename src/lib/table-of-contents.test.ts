import { describe, expect, it } from "vitest";
import {
  shouldShowTableOfContents,
  slugBaseForHeading,
  uniqueHeadingId,
} from "./table-of-contents";

describe("table of contents helpers", () => {
  it("creates readable heading slugs", () => {
    expect(slugBaseForHeading("Workflows vs Activities")).toBe(
      "workflows-vs-activities",
    );
    expect(slugBaseForHeading("Retries and idempotency")).toBe(
      "retries-and-idempotency",
    );
    expect(slugBaseForHeading("Kafka, WAL & CDC")).toBe("kafka-wal-and-cdc");
  });

  it("deduplicates repeated heading ids", () => {
    const usedIds = new Map<string, number>();

    expect(uniqueHeadingId("References", usedIds)).toBe("references");
    expect(uniqueHeadingId("References", usedIds)).toBe("references-1");
    expect(uniqueHeadingId("References", usedIds)).toBe("references-2");
  });

  it("shows a table of contents only for a title and three or more parts", () => {
    const items = ["Title", "One", "Two", "Three"].map((title) => ({
      id: title.toLowerCase(),
      title,
      depth: 2 as const,
    }));

    expect(shouldShowTableOfContents(undefined)).toBe(false);
    expect(shouldShowTableOfContents(items.slice(0, 3))).toBe(false);
    expect(shouldShowTableOfContents(items)).toBe(true);
  });
});
