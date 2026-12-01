"use client";

import Avatar from "./Avatar";
import { usePerson } from "@/lib/hooks/usePeople";

/**
 * The one way to show a person: avatar, real name and a muted @login. The name comes from a shared, cached
 * lookup; until it is known (or when GitHub has no name for them) only the @login shows.
 * Pass `name` or `avatarUrl` when the screen already has them.
 */
export default function PersonName({
  login,
  name,
  avatarUrl,
  size = 24,
  hideAvatar = false,
  className = "",
}: {
  login: string;
  name?: string;
  avatarUrl?: string;
  size?: number;
  hideAvatar?: boolean;
  className?: string;
}) {
  const clean = login.replace(/^@/, "");
  const known = usePerson(clean);
  const shown = name && name.toLowerCase() !== clean.toLowerCase() ? name : known.name;
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      {hideAvatar ? null : <Avatar src={avatarUrl || known.avatarUrl} login={clean} size={size} />}
      <span className="min-w-0 truncate">
        {shown ? <span className="font-semibold text-text">{shown} </span> : null}
        <span className={shown ? "text-muted" : "font-medium text-text"}>@{clean}</span>
      </span>
    </span>
  );
}
