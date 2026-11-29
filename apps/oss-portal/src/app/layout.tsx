
import VerticalArrivalBootstrap from "@coding-club/scrapbook-ui/VerticalArrivalBootstrap";
import type { Metadata } from "next";
import { VerticalNavbar } from "@coding-club/scrapbook-ui";
import { portalMetadata } from "@coding-club/scrapbook-ui/portal-seo";
import portalConfig from "../../portal.config.json";
import { getTracks } from "@/lib/tracks";
import { getSections } from "@/lib/sections";

import "./globals.css";
import "@coding-club/content-render/styles/track-view.css";
import "@coding-club/scrapbook-ui/scrapbook.css";
import "@coding-club/scrapbook-ui/responsive.css";
import "@coding-club/scrapbook-ui/vertical-portal.css";
import "@coding-club/scrapbook-ui/article.css";

export const metadata: Metadata = portalMetadata({
  portalId: portalConfig.portalId,
  name: portalConfig.name,
  description: portalConfig.description,
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <VerticalArrivalBootstrap />
      </head>

      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>

        <VerticalNavbar
          name={portalConfig.name}
          slug={portalConfig.verticalSlug}
          sections={getSections().sections.filter(
            (section) =>
              section.type !== "events" &&
              section.type !== "resources"
          )}
          extraLinks={[
            { href: "/about", label: "about" },
            { href: "/events", label: "events" },
            { href: "/resources", label: "resources" },
            ...(getTracks().length
              ? [{ href: "/tracks", label: "tracks" }]
              : []),
          ]}
        />

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>

        <footer className="vertical-footer">
          SSN Coding Club · {portalConfig.name}
        </footer>
      </body>
    </html>
  );
}
