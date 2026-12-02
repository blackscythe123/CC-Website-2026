import type { Metadata } from "next";
import PreviewFrame from "./PreviewFrame";

export const metadata: Metadata = { title: "Section preview", robots: { index: false, follow: false } };

/** The Studio's live section preview frame: it shows only what the Studio page posts to it. */
export default function SectionPreviewPage() {
  return <PreviewFrame />;
}
