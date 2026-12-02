import { MAIN_PORTAL_URL } from "@/lib/verticals";
import { FULL_NAME } from "@/lib/repo";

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

/**
 * Where a review preview loads a site image (/images/..., /uploads/...) from. Uploads exist only on the
 * request's branch until it is published, so load them from the exact commit being previewed (the repo
 * is public). Without a known commit, fall back to the main site, never the CMS's own host.
 */
export function requestImageSrc(src: string, headSha?: string, repo = FULL_NAME, mainPortalUrl = MAIN_PORTAL_URL): string {
  const v = src.trim();
  if (!/^\/(?:images|uploads)\/[^\s"'<>\?#]+$/.test(v) || v.includes("..")) return src;
  if (headSha && /^[0-9a-f]{40}$/.test(headSha)) return `https://raw.githubusercontent.com/${repo}/${headSha}/apps/main-portal/public${v}`;
  return `${mainPortalUrl.replace(/\/+$/, "")}${v}`;
}

/** Points every site image in rendered preview HTML at requestImageSrc. */
export function withRequestImages(html: string, headSha?: string): string {
  return html.replace(/(<img\b[^>]*?\ssrc=")([^"]*)(")/g, (_m, a: string, src: string, b: string) => `${a}${requestImageSrc(src, headSha)}${b}`);
}
