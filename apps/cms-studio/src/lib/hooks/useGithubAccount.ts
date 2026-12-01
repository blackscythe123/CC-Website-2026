"use client";

import { useEffect, useState } from "react";
import { ACCOUNT_CHECK_DEBOUNCE_MS, interpretCheck, typedLogin, type AccountCheck } from "@/lib/accountCheck";
import { readApiJson } from "@/lib/hooks/apiClient";

/**
 * Checks that what is typed is a real GitHub account (the same lookup the role form uses), after the typing
 * pauses. The answer belongs to the exact text it was asked for, so Add never works on a stale answer.
 */
export function useGithubAccount(raw: string): { check: AccountCheck; login: string } {
  const login = typedLogin(raw);
  const [settled, setSettled] = useState("");
  const [answer, setAnswer] = useState<{ login: string; check: AccountCheck } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSettled(login), login ? ACCOUNT_CHECK_DEBOUNCE_MS : 0);
    return () => clearTimeout(t);
  }, [login]);

  useEffect(() => {
    if (!settled) return;
    let cancelled = false;
    fetch(`/api/roles/check-user?username=${encodeURIComponent(settled)}`)
      .then((r) => readApiJson(r))
      .then((res) => !cancelled && setAnswer({ login: settled, check: interpretCheck(res) }))
      .catch(() => !cancelled && setAnswer({ login: settled, check: { state: "error", message: "Couldn't check that username. Try again shortly." } }));
    return () => {
      cancelled = true;
    };
  }, [settled]);

  if (!login) return { check: { state: "idle" }, login };
  if (answer && answer.login.toLowerCase() === login.toLowerCase()) return { check: answer.check, login };
  return { check: { state: "checking" }, login };
}
