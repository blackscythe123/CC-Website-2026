// content/club/roles.json shape check, used by CI (scripts/validate-content.mjs). The CMS normalizes this file
// leniently at runtime (apps/cms-studio/src/lib/roles.ts) and silently drops what it doesn't understand, so a
// typo (an unknown vertical, a bad login) would otherwise pass unnoticed. This returns every problem found.
import { TRACK_VERTICALS } from "./tracks.mjs";
import { CLUB_SECTION_TYPES, VERTICAL_SECTION_TYPES } from "./sections.mjs";
/** Section types a Head can grant: the vertical's own sections plus "people" (their team on the People page). Must match GRANTABLE_SECTION_TYPES in apps/cms-studio/src/lib/sections-auth.ts. */
export const GRANTABLE_SECTION_TYPES = [...VERTICAL_SECTION_TYPES, "people"];

/** Club sections a Superadmin can grant one by one: every club type except "people" (People has its own rules). */
export const CLUB_GRANTABLE_SECTION_TYPES = CLUB_SECTION_TYPES.filter((t) => t !== "people");

/** Same rule as GITHUB_USERNAME_REGEX in apps/cms-studio/src/lib/roles.ts. */
export const GITHUB_LOGIN_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

const ROLE_MAPS = ["vertical_heads", "deputies", "members"];
const REQUEST_ROLES = ["member", "deputy", "vertical_head"];
const REQUEST_STATUSES = ["pending", "approved", "rejected"];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function checkLogins(value, where, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${where} must be an array of GitHub usernames.`);
    return;
  }
  const seen = new Set();
  for (const login of value) {
    if (typeof login !== "string" || !GITHUB_LOGIN_RE.test(login)) {
      errors.push(`${where} has an invalid GitHub username: ${JSON.stringify(login)}.`);
      continue;
    }
    if (seen.has(login.toLowerCase())) errors.push(`${where} lists "${login}" twice.`);
    seen.add(login.toLowerCase());
  }
}

/** @returns {string[]} problems; empty when roles.json is well formed. */
export function validateRolesJson(json, verticals = TRACK_VERTICALS) {
  const errors = [];
  if (!isObject(json)) return ["roles.json must be a JSON object."];

  if (!Array.isArray(json.superadmins) || json.superadmins.length === 0) {
    errors.push("superadmins must be a non-empty array of GitHub usernames.");
  } else {
    checkLogins(json.superadmins, "superadmins", errors);
  }

  for (const key of ROLE_MAPS) {
    const map = json[key];
    if (!isObject(map)) {
      errors.push(`${key} must be an object keyed by vertical.`);
      continue;
    }
    for (const [vertical, logins] of Object.entries(map)) {
      if (!verticals.includes(vertical)) {
        errors.push(`${key} has unknown vertical "${vertical}". Must be one of: [${verticals.join(", ")}].`);
        continue;
      }
      checkLogins(logins, `${key}.${vertical}`, errors);
      if (key === "vertical_heads" && Array.isArray(logins) && logins.length > 1) {
        errors.push(`vertical_heads.${vertical} has ${logins.length} people; a vertical has exactly one Head.`);
      }
    }
  }

  if (json.section_editors !== undefined) {
    if (!isObject(json.section_editors)) {
      errors.push("section_editors must be an object: { <vertical>: { <section-type>: [logins] } }.");
    } else {
      for (const [vertical, types] of Object.entries(json.section_editors)) {
        if (!verticals.includes(vertical)) {
          errors.push(`section_editors has unknown vertical "${vertical}".`);
          continue;
        }
        if (!isObject(types)) {
          errors.push(`section_editors.${vertical} must be an object keyed by section type.`);
          continue;
        }
        for (const [type, logins] of Object.entries(types)) {
          if (!GRANTABLE_SECTION_TYPES.includes(type)) {
            errors.push(`section_editors.${vertical} has unknown section type "${type}". Must be one of: [${GRANTABLE_SECTION_TYPES.join(", ")}].`);
            continue;
          }
          checkLogins(logins, `section_editors.${vertical}.${type}`, errors);
        }
      }
    }
  }

  if (json.pr_heads !== undefined) checkLogins(json.pr_heads, "pr_heads", errors);

  // Owner decision 2026-12-01: Office Bearers edit the club sections; a Superadmin may also grant one club section.
  if (json.office_bearers !== undefined) checkLogins(json.office_bearers, "office_bearers", errors);
  if (json.club_section_editors !== undefined) {
    if (!isObject(json.club_section_editors)) {
      errors.push("club_section_editors must be an object: { <club-section-type>: [logins] }.");
    } else {
      for (const [type, logins] of Object.entries(json.club_section_editors)) {
        if (!CLUB_GRANTABLE_SECTION_TYPES.includes(type)) {
          errors.push(`club_section_editors has unknown section type "${type}". Must be one of: [${CLUB_GRANTABLE_SECTION_TYPES.join(", ")}].`);
          continue;
        }
        checkLogins(logins, `club_section_editors.${type}`, errors);
      }
    }
  }

  if (json.pending_requests !== undefined) {
    if (!Array.isArray(json.pending_requests)) {
      errors.push("pending_requests must be an array.");
    } else {
      json.pending_requests.forEach((r, i) => {
        const where = `pending_requests[${i}]`;
        if (!isObject(r)) return errors.push(`${where} must be an object.`);
        if (typeof r.username !== "string" || !GITHUB_LOGIN_RE.test(r.username)) errors.push(`${where}.username is not a valid GitHub username.`);
        if (!REQUEST_ROLES.includes(r.requestedRole)) errors.push(`${where}.requestedRole must be one of: [${REQUEST_ROLES.join(", ")}].`);
        if (!verticals.includes(r.vertical)) errors.push(`${where}.vertical "${r.vertical}" is not a known vertical.`);
        if (!REQUEST_STATUSES.includes(r.status)) errors.push(`${where}.status must be one of: [${REQUEST_STATUSES.join(", ")}].`);
      });
    }
  }

  for (const key of Object.keys(json)) {
    if (![...ROLE_MAPS, "superadmins", "section_editors", "pr_heads", "office_bearers", "club_section_editors", "pending_requests"].includes(key)) {
      errors.push(`Unknown top-level key "${key}" in roles.json.`);
    }
  }
  return errors;
}
