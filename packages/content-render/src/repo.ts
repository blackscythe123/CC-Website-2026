// The public repository the sites read live content from (leaderboard). One place to change when the repo
// moves to the club organisation. Configured in content/club/site.json.
import site from "../../../content/club/site.json";

export const CONTENT_REPO = `${site.repo.owner}/${site.repo.name}`;
export const CONTENT_RAW_BASE = `https://raw.githubusercontent.com/${CONTENT_REPO}/${site.repo.branch}`;

/** Raw URL of a vertical's (or the Club's, scope "club") live section file (e.g. leaderboard.json). */
export function liveSectionUrl(vertical: string, file: "leaderboard.json"): string {
  if (!/^[a-z0-9-]+$/.test(vertical)) throw new Error("bad vertical");
  if (vertical === "club") return `${CONTENT_RAW_BASE}/content/club/${file}`;
  return `${CONTENT_RAW_BASE}/content/verticals/${vertical}/${file}`;
}
