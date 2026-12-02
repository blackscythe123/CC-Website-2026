"use client";
import { CircleCheck, CircleOff } from "lucide-react";
import type { SectionType } from "@coding-club/content-schema/sections";
import { sectionStatus } from "./sectionStatus";

/** One line above a section's editor: is this section shown on the site, and how to change that. */
export default function SectionStatusLine(props: { type: SectionType; sections: { type: string }[] | undefined; site: string; canSwitch: boolean }) {
  const { on, text } = sectionStatus(props);
  if (on === null) return null;
  const Icon = on ? CircleCheck : CircleOff;
  return (
    <p role="status" className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${on ? "border-border text-fg" : "border-warning/40 bg-warning/10 text-fg"}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${on ? "text-success" : "text-warning"}`} aria-hidden />
      <span>{text}</span>
    </p>
  );
}
