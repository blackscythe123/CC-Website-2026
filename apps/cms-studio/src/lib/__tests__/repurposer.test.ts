import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generateRepurposePack } from "@/lib/repurposer";

// Bugs (owner report, 2026-12-01, "Master Guide: 3D Environments and XR"):
// 1. X post 1 was 392/280 characters; 2. posts carried raw Markdown such as "[1. Essential terms](#1-essential-terms)"
// from the table of contents; 3. every link pointed at the never-bought *.codingclub.tech addresses, which don't resolve.
const portals = JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "..", "..", "content", "club", "portals.json"), "utf8"));
const list: { id?: string; slug?: string; domain: string }[] = Array.isArray(portals) ? portals : portals.portals;

const article = `---
title: "Master Guide: 3D Environments and XR"
summary: "${"A long summary about immersive 3D environments, AR, VR and MR experiences built with Three.js, React Three Fiber, WebXR and IWSDK. ".repeat(3)}"
author: "Mehanth T"
authorUsername: "Itz-mehanth"
vertical: "ar-vr-game-dev"
---

## Contents

- [1. Essential terms](#1-essential-terms)
- [2. Choose the existing runtime](#2-choose-the-existing-runtime)
- [3. Package map](#3-package-map)

## 1. Essential terms

**WebXR** is the browser API for *immersive* sessions. See [the spec](https://www.w3.org/TR/webxr/) and \`navigator.xr\`.

## 2. Choose the existing runtime

Use the runtime the project already ships. ![diagram](/uploads/x.webp)

## 3. Package map

| a | b |
|---|---|
| three | rendering |
`;

describe("repurpose pack", () => {
  const pack = generateRepurposePack(article, "master-guide-3d-environments-and-xr", "ar-vr-game-dev");
  const all = [...pack.twitterThread, pack.linkedInPost, pack.discordSnippet, pack.whatsAppSnippet];

  it("every_x_post_fits_in_280_characters", () => {
    for (const t of pack.twitterThread) expect(t.length).toBeLessThanOrEqual(280);
  });

  it("posts_are_plain_text_without_raw_markdown_links_or_the_table_of_contents", () => {
    for (const text of all) {
      expect(text).not.toMatch(/\]\(|\(#[a-z0-9-]+\)|!\[/);
      expect(text).not.toContain("Essential terms](#");
    }
    expect(pack.twitterThread.join("\n")).not.toMatch(/\*\*WebXR\*\*|\|---/);
  });

  it("links_point_at_the_live_portal_address_from_portals_json", () => {
    const arvr = list.find((p) => p.id === "ar-vr-portal" || p.slug === "ar-vr-game-dev")!;
    expect(pack.canonicalUrl).toBe(`https://${arvr.domain}/posts/master-guide-3d-environments-and-xr`);
    for (const text of all) expect(text).not.toMatch(/https:\/\/[a-z]+\.codingclub\.tech/);
  });
});
