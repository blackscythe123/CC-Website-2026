import type { Metadata } from "next";
import EventsBooks from "@coding-club/scrapbook-ui/EventsBooks";
import { toEvents } from "@coding-club/scrapbook-ui/sections-view";
import {
  verticalCategories,
  type VerticalSlug,
} from "@coding-club/scrapbook-ui/vertical-content";
import { getSections } from "@/lib/sections";
import portalConfig from "../../../portal.config.json";

export const metadata: Metadata = {
  title: "Events",
  description: `Past and upcoming events from ${portalConfig.name}.`,
};

export default function EventsPage() {
  const data = getSections();
  const slug = portalConfig.verticalSlug as VerticalSlug;
  const category = verticalCategories[slug];
  const events = toEvents(data.events, category, slug);

  const heading = data.sections.find(
    (section) => section.type === "events"
  )?.title;

  return (
    <div className="ssn-scroll-site vertical-portal">
      <section
        id="section-events"
        className="ssn-scroll-panel"
        aria-label="OSS events"
      >
        <EventsBooks
          events={events}
          heading={heading?.toUpperCase() || "OSS EVENTS"}
        />
      </section>
    </div>
  );
}