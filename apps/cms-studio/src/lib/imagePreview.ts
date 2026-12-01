import { MAIN_PORTAL_URL } from "@/lib/verticals";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

/**
 * What an image field's preview should load, or null when there is nothing to show.
 * - A picture picked in this editor (not saved yet): shown from the file itself.
 * - A site path (/images/..., /uploads/...): those files live on the main site, so load them from there.
 * - An https link: loaded as is. Anything else (http:, data:, javascript:, typos) shows no preview.
 */
export function imagePreviewSrc(value: string, pending?: { filename: string; base64: string } | null, mainPortalUrl = MAIN_PORTAL_URL): string | null {
  if (pending?.base64) {
    const ext = (pending.filename.split(".").pop() || "").toLowerCase();
    const mime = MIME[ext];
    return mime ? `data:${mime};base64,${pending.base64}` : null;
  }
  const v = value.trim();
  if (/^\/(?:images|uploads)\/[^\s"'<>\\]+$/.test(v) && !v.includes("..")) return `${mainPortalUrl.replace(/\/+$/, "")}${v}`;
  if (/^https:\/\/[^\s"'<>\\]+$/i.test(v)) return v;
  return null;
}
