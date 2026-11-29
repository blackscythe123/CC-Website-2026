
import Link from "next/link";
import type { Metadata } from "next";
import SectionHeadingText from "@coding-club/scrapbook-ui/SectionHeadingText";
import portalConfig from "../../../portal.config.json";

export const metadata: Metadata = {
  title: "About",
  description: portalConfig.description,
};

const activities = [
  {
    title: "Learn",
    description:
      "Explore Git, GitHub, version control and the fundamentals of open-source development.",
  },
  {
    title: "Contribute",
    description:
      "Discover open-source projects, resolve issues and make meaningful contributions.",
  },
  {
    title: "Collaborate",
    description:
      "Work with fellow developers, exchange ideas and build projects together.",
  },
  {
    title: "Grow",
    description:
      "Explore mentorship programs, improve technical skills and become an active member of the open-source community.",
  },
];

export default function AboutPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12 space-y-10">
      <header className="border-b border-black pb-6 space-y-2">
        <p className="font-mono text-xs uppercase tracking-wider text-neutral-500">
          SSN Coding Club
        </p>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          <SectionHeadingText text="About OSS" />
        </h1>
        <p className="text-neutral-600">
          Learn. Build. Contribute. Collaborate.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">
          Who we are
        </h2>
        <p className="text-neutral-600 leading-relaxed">
          The Open Source Software (OSS) vertical of SSN Coding
          Club is a community of students passionate about open-source
          development, collaborative learning and building software
          that makes a difference.
        </p>
        <p className="text-neutral-600 leading-relaxed">
          We aim to bridge the gap between learning to code and
          contributing to real-world software projects by creating
          opportunities for students to explore, experiment and
          collaborate.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">
          Our mission
        </h2>
        <p className="text-neutral-600 leading-relaxed">
          To foster a culture of open-source contribution within
          SSN by making open-source development accessible to
          students of all skill levels and encouraging knowledge
          sharing, innovation and community-driven development.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">
          What we do
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {activities.map((activity) => (
            <div
              key={activity.title}
              className="border border-black p-5 space-y-2 hover:bg-black/5 transition"
            >
              <h3 className="text-xl font-extrabold">
                {activity.title}
              </h3>
              <p className="text-neutral-600">
                {activity.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">
          Start your open-source journey
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/events"
            className="block border border-black p-5 space-y-2 hover:bg-black/5 transition"
          >
            <h3 className="text-xl font-extrabold underline underline-offset-4">
              Events ↗
            </h3>
            <p className="text-neutral-600">
              Explore our workshops, sessions and initiatives.
            </p>
          </Link>

          <Link
            href="/resources"
            className="block border border-black p-5 space-y-2 hover:bg-black/5 transition"
          >
            <h3 className="text-xl font-extrabold underline underline-offset-4">
              Resources ↗
            </h3>
            <p className="text-neutral-600">
              Find guides, programs and contribution opportunities.
            </p>
          </Link>
        </div>
      </section>
    </section>
  );
}
