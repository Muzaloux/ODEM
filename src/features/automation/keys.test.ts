import { describe, expect, it } from "vitest";
import { followUpExecutionKey, followUpNotificationKey } from "./keys";

describe("follow-up reminder idempotency keys", () => {
  it("uses one stable key for all invocations in the same UTC hour", () => {
    expect(followUpExecutionKey(new Date("2026-12-05T09:02:00Z"))).toBe(followUpExecutionKey(new Date("2026-12-05T09:59:59Z")));
    expect(followUpExecutionKey(new Date("2026-12-05T10:00:00Z"))).not.toBe(followUpExecutionKey(new Date("2026-12-05T09:59:59Z")));
  });

  it("deduplicates a task reminder by task and UTC due date", () => {
    expect(followUpNotificationKey("task-1", new Date("2026-12-05T01:00:00Z"))).toBe("follow-up:task-1:2026-12-05");
    expect(followUpNotificationKey("task-2", new Date("2026-12-05T01:00:00Z"))).not.toBe(followUpNotificationKey("task-1", new Date("2026-12-05T01:00:00Z")));
  });
});
