"use client";

import { useState } from "react";
import { CircleCheck, Plus, TriangleAlert } from "lucide-react";
import { Avatar, Button, Field, Input, Spinner } from "@/components/ui";
import { useGithubAccount } from "@/lib/hooks/useGithubAccount";
import { NO_ACCOUNT_MESSAGE, canAdd } from "@/lib/accountCheck";

/**
 * A username box whose Add button works only once the GitHub account is found. It shows the account's picture and
 * name so the right person is added. `problem` lets the caller refuse a login (for example "already in the list").
 */
export default function AddByUsername({
  id,
  label = "GitHub username",
  busy = false,
  problem,
  onAdd,
}: {
  id: string;
  label?: string;
  busy?: boolean;
  /** A reason this login can't be added, or null. */
  problem?: (login: string) => string | null;
  onAdd: (login: string) => void;
}) {
  const [text, setText] = useState("");
  const { check, login } = useGithubAccount(text);
  const found = check.state === "found" ? check.user : null;
  const refused = found && problem ? problem(found.login) : null;
  const ready = canAdd(check, login, found?.login) && !refused;

  const add = () => {
    if (!ready || !found) return;
    onAdd(found.login);
    setText("");
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label={label} htmlFor={id} className="w-56">
          <div className="relative">
            <Input
              id={id}
              autoComplete="off"
              value={text}
              placeholder="username"
              onChange={(e) => setText(e.target.value.replace(/^@/, "").trim())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            {check.state === "checking" ? (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted">
                <Spinner size={14} />
              </span>
            ) : null}
          </div>
        </Field>
        <Button size="sm" icon={Plus} disabled={!ready || busy} onClick={add}>
          Add
        </Button>
      </div>
      <div aria-live="polite" className="min-h-5 text-[13px]">
        {found ? (
          <p className="flex flex-wrap items-center gap-2">
            <Avatar src={found.avatar_url} login={found.login} size={22} />
            <span className="font-semibold">{found.name}</span>
            <span className="text-muted">@{found.login}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <CircleCheck className="h-3.5 w-3.5" aria-hidden />
              GitHub account found
            </span>
          </p>
        ) : null}
        {check.state === "missing" ? (
          <p className="flex items-center gap-1.5 text-warning">
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
            {NO_ACCOUNT_MESSAGE}
          </p>
        ) : null}
        {check.state === "error" ? <p className="text-warning">{check.message}</p> : null}
        {refused ? <p className="text-warning">{refused}</p> : null}
      </div>
    </div>
  );
}
