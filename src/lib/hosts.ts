/** Hostnames of the chapters: how they are written in the database and in links. */

const HOSTNAME = /^(?=.{1,253}(?::|$))[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/;

/** The host of a request or an entered address as the database has it: "Example.org:443" → "example.org". Null if it is none */
export function normalizeHost(host: string | null | undefined): string | null {
  const name = (host ?? "").trim().toLowerCase().replace(/\.(?=:|$)/, "").replace(/:(80|443)$/, "");
  return HOSTNAME.test(name) ? name : null;
}

/** "localhost" and "leipzig.localhost" lead to this machine, also without DNS */
const isLocal = (hostname: string) => /^([a-z0-9-]+\.)*localhost(:\d+)?$/.test(hostname);

/** Base of every link. Always https, except on a developer's machine */
export const originOf = (hostname: string) => `${isLocal(hostname) ? "http" : "https"}://${hostname}`;
