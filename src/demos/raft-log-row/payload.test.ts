import { expect, it } from "vitest";
import { conflictLesson } from "../raft-log-conflicts/model";
import { pointOnRoute } from "../raft-election-overview/layout";

it.each([false, true])(
  "keeps complete repair packets within the stage (compact=%s)",
  (compact) => {
    const lesson = conflictLesson(compact);
    for (const message of lesson.messages) {
      const halfWidth = lesson.layout.payloadWidth / 2;
      const halfHeight =
        (message.payload.length === 2 ? 48 : message.payload.length * 18 + 10) /
        2;
      for (let sample = 0; sample <= 100; sample++) {
        const [x, y] = pointOnRoute(lesson.route(message), sample / 100);
        expect(x - halfWidth).toBeGreaterThanOrEqual(0);
        expect(x + halfWidth).toBeLessThanOrEqual(lesson.layout.width);
        expect(y - halfHeight).toBeGreaterThanOrEqual(0);
        expect(y + halfHeight).toBeLessThanOrEqual(lesson.layout.height);
      }
    }
  },
);

it("distinguishes RPC terms, previous-entry terms, and commit indices", () => {
  const repair = conflictLesson(false);
  expect(
    repair.messages.find((message) => message.kind === "repair")?.payload,
  ).toEqual(["Entry #4", "Term: 7", "Prev: #3/T5", "Commit: 4"]);
  expect(
    repair.messages.find((message) => message.kind === "ack")?.payload,
  ).toEqual(["Ack", "Stored #4", "Term: 7"]);
});
