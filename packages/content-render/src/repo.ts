// The public repository the sites read live content from (leaderboard). One place to change when the repo
// moves to the club organisation. Only the main branch is ever read.
export const CONTENT_REPO = "blackscythe123/CC-Website-2026";
export const CONTENT_RAW_BASE = `https://raw.githubusercontent.com/${CONTENT_REPO}/main`;

/** Raw URL of a vertical's live section file (e.g. leaderboard.json). */
export function liveSectionUrl(vertical: string, file: "leaderboard.json"): string {
  if (!/^[a-z0-9-]+$/.test(vertical)) throw new Error("bad vertical");
  return `${CONTENT_RAW_BASE}/content/verticals/${vertical}/${file}`;
}
