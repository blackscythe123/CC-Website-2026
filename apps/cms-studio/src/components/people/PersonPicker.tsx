"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ExternalLink, Search } from "lucide-react";
import { Avatar } from "@/components/ui";
import { githubAvatarUrl } from "@/lib/avatar";
import { usePeopleNames } from "@/lib/hooks/usePeople";
import { ROLE_ORDER, matchPeople, type PickerPerson } from "./pickerPeople";

/**
 * A searchable person dropdown: each row shows the GitHub picture, name, @username, role and verticals, with a
 * link to the GitHub profile. Grouped by role (Heads, Deputies, Members, PR Heads). Picking a row calls onPick.
 */
export default function PersonPicker({
  people,
  onPick,
  label,
  verticalName = (v) => v,
  disabled = false,
}: {
  people: PickerPerson[];
  onPick: (login: string) => void;
  /** Accessible name, e.g. "Add someone to Events". */
  label: string;
  verticalName?: (vertical: string) => string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const names = usePeopleNames(people.map((p) => p.login));
  const shown = useMemo(() => matchPeople(people, query, names, verticalName), [people, query, names, verticalName]);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    search.current?.focus();
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (login: string) => {
    onPick(login);
    setOpen(false);
    setQuery("");
    setActive(0);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      pick(shown[active].login);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const empty = people.length === 0;
  let lastRole = "";
  return (
    <div ref={root} className="relative w-full max-w-md">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled || empty}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 text-left text-sm text-muted hover:border-accent disabled:opacity-60"
      >
        <span>{empty ? "No one left to add" : "Pick a person..."}</span>
        <ChevronDown className="h-4 w-4" aria-hidden />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-xl">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-4 w-4 text-muted" aria-hidden />
            <input
              ref={search}
              role="combobox"
              aria-label={`Search people: ${label}`}
              aria-controls={listId}
              aria-expanded
              aria-activedescendant={shown[active] ? `${listId}-${shown[active].login}` : undefined}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
              placeholder="Search by name, username, role or vertical"
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </div>
          <ul id={listId} role="listbox" aria-label={label} className="max-h-80 overflow-y-auto py-1">
            {shown.length === 0 ? <li className="px-3 py-3 text-sm text-muted">No one matches.</li> : null}
            {shown.map((p, i) => {
              const heading = p.role !== lastRole ? p.role : null;
              lastRole = p.role;
              const name = names[p.login.toLowerCase()];
              return (
                <li key={p.login} role="presentation">
                  {heading ? (
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {heading === "PR Head" ? "PR Heads" : heading === "Deputy" ? "Deputies" : `${heading}s`}
                    </p>
                  ) : null}
                  <div
                    id={`${listId}-${p.login}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(p.login)}
                    className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? "bg-accent/10" : ""}`}
                  >
                    <Avatar src={githubAvatarUrl(p.login, 32)} login={p.login} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{name || `@${p.login}`}</span>
                      <span className="block truncate text-xs text-muted">
                        {name ? `@${p.login} · ` : ""}
                        {p.role}
                        {p.verticals.length ? ` · ${p.verticals.map(verticalName).join(", ")}` : ""}
                      </span>
                    </span>
                    <a
                      href={`https://github.com/${encodeURIComponent(p.login)}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`GitHub profile of @${p.login} (opens in a new tab)`}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-accent hover:underline"
                    >
                      GitHub <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export { ROLE_ORDER };
