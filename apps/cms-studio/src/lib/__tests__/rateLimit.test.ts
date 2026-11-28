import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rateLimit";

describe("createRateLimiter", () => {
  it("blocks over the limit within a window and lets the user back in after it", () => {
    const l = createRateLimiter(3, 1000);
    expect([1, 2, 3, 4].map(() => l.check("a", 0))).toEqual([true, true, true, false]);
    expect(l.check("b", 0)).toBe(true);
    expect(l.check("a", 1001)).toBe(true);
  });
  it("evicts entries older than the window so the map doesn't grow forever", () => {
    const l = createRateLimiter(3, 1000);
    for (let i = 0; i < 50; i++) l.check(`ip-${i}`, 0);
    expect(l.size()).toBe(50);
    l.check("late", 5000);
    expect(l.size()).toBe(1);
  });
});
