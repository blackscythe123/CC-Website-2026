/**
 * What a message from the giscus iframe means for our comments box.
 * Any real answer means giscus loaded: a height report, or an error such as "Discussion not found", which is
 * what giscus sends on a page nobody has commented on yet while it shows the sign-in and comment box.
 * Only silence (no message at all) should ever lead to "The discussion couldn't load here".
 */
/** Height for an answer without a height report (e.g. "Discussion not found"): fits giscus's sign-in and comment form. */
export const GISCUS_OPEN_HEIGHT = 560;

export function giscusFrameUpdate(data: unknown): { ready: boolean; height?: number } {
  if (!data || typeof data !== "object") return { ready: false };
  const d = data as Record<string, unknown>;
  if (typeof d.resizeHeight === "number" && d.resizeHeight > 0) {
    return { ready: true, height: Math.min(Math.ceil(d.resizeHeight), 20000) };
  }
  if (typeof d.error === "string" && d.error) return { ready: true, height: GISCUS_OPEN_HEIGHT };
  return { ready: false };
}
