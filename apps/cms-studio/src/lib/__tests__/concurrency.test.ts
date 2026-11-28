import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "@/lib/concurrency";

describe("mapWithConcurrency", () => {
  it("never has more than the limit in flight and keeps result order", async () => {
    let inFlight = 0;
    let max = 0;
    const out = await mapWithConcurrency(Array.from({ length: 30 }, (_, i) => i), 6, async (n) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 2));
      inFlight--;
      return n * 2;
    });
    expect(max).toBe(6);
    expect(out).toEqual(Array.from({ length: 30 }, (_, i) => i * 2));
  });
  it("handles an empty list", async () => {
    expect(await mapWithConcurrency([], 6, async () => 1)).toEqual([]);
  });
});
