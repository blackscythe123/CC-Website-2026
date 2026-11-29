import type { Metadata } from "next";
import Link from "next/link";
import SectionHeadingText from "@coding-club/scrapbook-ui/SectionHeadingText";
import { getSections } from "@/lib/sections";
import { getTracks } from "@/lib/tracks";
import portalConfig from "../../../portal.config.json";

export const metadata: Metadata = {
  title: "Resources",
  description: `References and resources from ${portalConfig.name}.`,
};

export default function ResourcesPage() {
  const { resources } = getSections();
  const tracks = getTracks();

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 space-y-8">
      <header className="border-b border-black pb-6 space-y-2">
        <p className="text-xs uppercase tracking-wider text-neutral-500">
          {portalConfig.name}
        </p>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-black">
          <SectionHeadingText text="Resources" />
        </h1>

        <p className="text-neutral-600">
          Explore useful references, learning materials and
          open-source opportunities.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold text-black">
          References
        </h2>

        {resources.length === 0 ? (
          <p className="text-neutral-600">
            No resources have been published yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {resources.map((resource) => (
              <article
                key={resource.slug}
                className="border border-black p-5 hover:bg-neutral-50 transition space-y-2"
              >
                <p className="text-xs uppercase text-neutral-500">
                  {resource.type} · {resource.level}
                </p>

                <h3 className="text-lg font-extrabold">
                  {resource.title}
                </h3>

                <p className="text-sm text-neutral-600">
                  {resource.description}
                </p>

                {resource.url && (
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-bold underline"
                  >
                    Visit resource ↗
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {tracks.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-extrabold text-black">
            Learning tracks
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            {tracks.map(({ slug, track }) => (
              <Link
                key={slug}
                href={`/tracks/${slug}`}
                className="border border-black p-5 hover:bg-neutral-50 transition space-y-2"
              >
                <h3 className="text-lg font-extrabold">
                  {track.title}
                </h3>

                <p className="text-sm text-neutral-600">
                  {track.summary}
                </p>

                <p className="text-xs text-neutral-500">
                  {track.topics.length} topics
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}