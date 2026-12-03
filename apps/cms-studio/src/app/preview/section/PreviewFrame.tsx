"use client";
// Drawn inside the Studio's preview frame with the sites' own components, so a preview looks like the site.
import { useEffect, useState } from "react";
import AboutSection from "@coding-club/scrapbook-ui/AboutSection";
import { VerticalArrivalCard } from "@coding-club/scrapbook-ui/VerticalArrival";
import VerticalPortalHome from "@coding-club/scrapbook-ui/VerticalPortalHome";
import ClubSection from "@coding-club/scrapbook-ui/ClubSection";
import EventsBooks from "@coding-club/scrapbook-ui/EventsBooks";
import ProjectsIsolated from "@coding-club/scrapbook-ui/ProjectsIsolated";
import RoadmapLab from "@coding-club/scrapbook-ui/RoadmapLab";
import AboutLetter from "@coding-club/scrapbook-ui/AboutLetter";
import People from "@coding-club/scrapbook-ui/People";
import PlannedSectionPreview from "@coding-club/scrapbook-ui/PlannedSectionPreview";
import { peopleTeams } from "@coding-club/scrapbook-ui/people-teams";
import { toEvents, toProjects, type PortalSectionsData } from "@coding-club/scrapbook-ui/sections-view";
import type { VerticalSlug } from "@coding-club/scrapbook-ui/vertical-content";
import "@coding-club/scrapbook-ui/scrapbook.css";
import "@coding-club/scrapbook-ui/responsive.css";
import "@coding-club/scrapbook-ui/vertical-portal.css";
import { PREVIEW_MESSAGE, readPreviewMessage, type PreviewModel } from "@/components/sections/previewModel";

const paper: React.CSSProperties = { background: "#f7ead7", color: "#172e30", minHeight: "100vh", padding: 24, fontFamily: "'IBM Plex Mono', ui-monospace, monospace" };
const note: React.CSSProperties = { fontSize: 12, opacity: 0.7, margin: "0 0 10px" };
const warn: React.CSSProperties = { fontSize: 13, margin: "0 0 8px", padding: "8px 12px", borderRadius: 8, background: "#fff4d6", color: "#5a3b00", border: "1px solid #e8c56a", fontFamily: "ui-sans-serif, system-ui, sans-serif" };
const CLUB = "Coding Club";

function ClubBlock({ model }: { model: Extract<PreviewModel, { kind: "section" }> }) {
  const data = model.data as unknown as PortalSectionsData;
  switch (model.type) {
    case "events":
      return data.events.length ? <section id="section-events" className="ssn-scroll-panel"><EventsBooks events={toEvents(data.events, CLUB, "club")} /></section> : <PlannedSectionPreview type="events" label={CLUB} />;
    case "projects":
      return data.projects.length ? <section id="section-projects" className="ssn-scroll-panel"><ProjectsIsolated projects={toProjects(data.projects, CLUB, "club")} settled /></section> : <PlannedSectionPreview type="projects" label={CLUB} />;
    case "roadmap":
      return data.roadmap ? <section id="section-roadmap" className="vertical-roadmap-section"><RoadmapLab vertical={CLUB} roadmap={data.roadmap} command="club-roadmap_" /></section> : <PlannedSectionPreview type="roadmap" label={CLUB} roadmapMode="rail" />;
    case "about":
      return <section id="section-about" className="ssn-scroll-panel"><AboutLetter about={data.about} /></section>;
    case "people": {
      const teams = peopleTeams({}, (team) => (team === model.team ? model.people ?? [] : []));
      return <section id="section-people" className="ssn-scroll-panel"><People teams={teams} /></section>;
    }
    default:
      return <ClubSection type={model.type} data={data} />;
  }
}

function SectionView({ model }: { model: Extract<PreviewModel, { kind: "section" }> }) {
  const where = model.scope === "club" ? "the main site" : "your site";
  return (
    <div>
      <div style={{ padding: "12px 16px 4px", background: "#f7ead7" }}>
        <p style={note}>How this section looks on {where}, with your changes. Only this section is shown.</p>
        {model.notes.map((n) => (
          <p key={n} role="status" style={warn}>
            {n}
          </p>
        ))}
      </div>
      {model.scope === "club" ? (
        <div className="ssn-scroll-site">
          <ClubBlock model={model} />
        </div>
      ) : (
        <VerticalPortalHome slug={model.scope as VerticalSlug} only={model.type} sections={model.data as unknown as PortalSectionsData} />
      )}
    </div>
  );
}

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
  if (model.kind === "section") return <SectionView model={model} />;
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
  if (model.scope === "club")
    return (
      <div style={{ background: "#f7ead7" }}>
        <p style={{ ...note, padding: "12px 16px 0" }}>{model.aboutOn ? "The About letter on the main site." : "About is switched off, so the main site does not show this letter yet."}</p>
        <div className="ssn-scroll-site" style={{ opacity: model.aboutOn ? 1 : 0.45 }}>
          <section id="section-about" className="ssn-scroll-panel">
            <AboutLetter about={model.about} />
          </section>
        </div>
      </div>
    );
  return (
    <div style={paper}>
      <p style={note}>Card tagline: always shown on the card that opens your site, the main site&apos;s sticky note and the People page.</p>
      <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 28px" }}>
        <VerticalArrivalCard slug={model.scope} tagline={model.about.tagline} />
      </div>
      <p style={note}>{model.aboutOn ? "About block: shown on the site." : "About block: switched off, so the site does not show this yet."}</p>
      <div style={{ opacity: model.aboutOn ? 1 : 0.45 }}>
        <AboutSection title={model.title} about={model.about} />
      </div>
    </div>
  );
}
