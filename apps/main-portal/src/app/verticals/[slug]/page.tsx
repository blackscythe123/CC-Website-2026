import { notFound, permanentRedirect } from "next/navigation";
import { portalUrl } from "@coding-club/scrapbook-ui/portals";

// Owner decision 2026-12-01: a vertical's pages live on that vertical's portal. The old main-site hub address
// sends visitors there for good (next.config.ts does the same at the edge; this is the fallback).
export default async function VerticalRedirectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const origin = slug === "club" ? null : portalUrl(slug);
  if (!origin) notFound();
  permanentRedirect(origin);
}
