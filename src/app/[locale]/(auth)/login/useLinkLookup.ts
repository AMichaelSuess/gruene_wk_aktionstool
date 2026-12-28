"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { readJson } from "@/lib/api";

// The token is in the fragment, which only the browser sees, not the server.
// Opening a second link in the same tab changes just the fragment.
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const inFragment = (name: string) => new URLSearchParams(window.location.hash.slice(1)).get(name) ?? "";
const tokenInUrl = () => inFragment("token");
const emailInUrl = () => inFragment("email");

/** The token in the URL; empty if there is none, null while rendering on the server */
export function useLinkToken(): string | null {
  return useSyncExternalStore<string | null>(subscribe, tokenInUrl, () => null);
}

/** The address in the URL, if the link has one. Only to fill in a field, it proves nothing. */
export function useLinkEmail(): string {
  return useSyncExternalStore(subscribe, emailInUrl, () => "");
}

export type Lookup<T> = { state: "ready"; data: T } | { state: "invalid" } | { state: "error" };

async function lookUp<T>(endpoint: string, token: string): Promise<Lookup<T>> {
  if (!token) return { state: "invalid" };
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.ok) return { state: "ready", data: await readJson<T>(res) };
    return { state: res.status === 404 || res.status === 400 ? "invalid" : "error" };
  } catch {
    return { state: "error" };
  }
}

/**
 * For the pages behind links in emails: asks the server what the token in the
 * URL is good for. Changes nothing, because mail scanners open links too.
 */
export function useLinkLookup<T>(endpoint: string) {
  const token = useLinkToken();
  const [result, setResult] = useState<{ token: string; lookup: Lookup<T> } | null>(null);

  useEffect(() => {
    if (token === null) return;
    let current = true;
    void lookUp<T>(endpoint, token).then((lookup) => {
      if (current) setResult({ token, lookup });
    });
    return () => {
      current = false;
    };
  }, [endpoint, token]);

  /** Asks again. A form that is open stays open unless the link no longer works. */
  async function lookAgain(): Promise<Lookup<T>> {
    const lookup = await lookUp<T>(endpoint, token ?? "");
    if (lookup.state !== "error") setResult({ token: token ?? "", lookup });
    return lookup;
  }

  return {
    token: token ?? "",
    /** null while loading */
    lookup: result && result.token === token ? result.lookup : null,
    lookAgain,
  };
}
