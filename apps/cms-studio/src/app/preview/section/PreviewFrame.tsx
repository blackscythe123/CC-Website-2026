"use client";
// Drawn inside the Studio's preview frame with the sites' own components, so a preview looks like the site.
import { useEffect, useState } from "react";
import AboutSection from "@coding-club/scrapbook-ui/AboutSection";
import { VerticalArrivalCard } from "@coding-club/scrapbook-ui/VerticalArrival";
import { PREVIEW_MESSAGE, readPreviewMessage, type PreviewModel } from "@/components/sections/previewModel";

const paper: React.CSSProperties = { background: "#f7ead7", color: "#172e30", minHeight: "100vh", padding: 24, fontFamily: "'IBM Plex Mono', ui-monospace, monospace" };
const note: React.CSSProperties = { fontSize: 12, opacity: 0.7, margin: "0 0 10px" };

export default function PreviewFrame() {
  const [model, setModel] = useState<PreviewModel | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const m = readPreviewMessage(e, window.location.origin);
      if (m) setModel(m);
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: `${PREVIEW_MESSAGE}-ready` }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  if (!model) return <div style={paper}>Loading preview…</div>;
  if (model.kind === "menu")
    return (
      <div style={paper}>
        <p style={note}>{model.scope === "club" ? "The main site's menu, in this order." : "Your site's menu, in this order."}</p>
        <nav aria-label="Menu preview" style={{ background: "#101b25", color: "#fff", borderRadius: 9, padding: "14px 20px", display: "flex", flexWrap: "wrap", gap: "10px 22px", fontSize: 13 }}>
          {model.items.map((label, i) => (
            <span key={`${label}-${i}`}>
              {String(i + 1).padStart(2, "0")}. {label}
            </span>
          ))}
        </nav>
      </div>
    );
  return (
    <div style={paper}>
      {model.scope !== "club" ? (
        <>
          <p style={note}>Card tagline: always shown on the card that opens your site, the main site&apos;s sticky note and the People page.</p>
          <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 28px" }}>
            <VerticalArrivalCard slug={model.scope} tagline={model.about.tagline} />
          </div>
        </>
      ) : null}
      <p style={note}>{model.aboutOn ? "About block: shown on the site." : "About block: switched off, so the site does not show this yet."}</p>
      <div style={{ opacity: model.aboutOn ? 1 : 0.45 }}>
        <AboutSection title={model.title} about={model.about} />
      </div>
    </div>
  );
}
