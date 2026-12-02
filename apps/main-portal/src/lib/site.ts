// The main site's public URL, from the portal registry (content/club/portals.json, id "main-portal"), so
// metadata, the sitemap and robots.txt follow a domain change without code edits.
import portals from "../../../../content/club/portals.json";

export function siteUrl(): string {
  const main = (portals as { id: string; domain: string }[]).find((p) => p.id === "main-portal");
  if (!main?.domain) throw new Error("Main portal missing from content/club/portals.json");
  return `https://${main.domain}`;
}
