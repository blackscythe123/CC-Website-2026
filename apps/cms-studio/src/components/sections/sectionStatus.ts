import { SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";

/**
 * Whether the section being edited is shown on the site, in words (owner decision 2026-12-03: "About" meant two
 * different things and editors couldn't tell whether their edits would show). on=null: the list isn't known yet.
 */
export function sectionStatus({ type, sections, site, canSwitch }: { type: SectionType; sections: { type: string }[] | undefined; site: string; canSwitch: boolean }): { on: boolean | null; text: string } {
  const how = canSwitch ? "Tick it in “Shown on the portal” above to show it." : "Ask your Head (or a Superadmin) to switch it on.";
  if (!sections) return { on: null, text: "" };
  const on = sections.some((s) => s.type === type);
  if (type === "about")
    return {
      on,
      text: `The card tagline always shows on ${site}. The About block (heading and introduction) is ${on ? "switched on, so it shows too." : `switched off, so it doesn’t show. ${how}`}`,
    };
  const name = SECTION_TYPES[type]?.label ?? type;
  return on
    ? { on, text: `${name} is switched on: what you publish here shows on ${site}.` }
    : { on, text: `${name} is switched off, so it doesn’t show on ${site} yet. ${how}` };
}

/** The name of a section's row in "Shown on the portal": says what the switch controls. */
export function switchLabel(type: string): string {
  if (type === "about") return "About block (heading + introduction)";
  return SECTION_TYPES[type as SectionType]?.label ?? type;
}
