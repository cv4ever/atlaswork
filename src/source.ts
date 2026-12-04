// The link a visit came from (launch plan step 2): its `utm_source` and `utm_content`, kept on this device as
// `source:content` for 30 days, the first link winning, like the waitlist's `source` once did. The anonymous counts
// carry it (usage.ts), and an account made in its first day records it once (`set_account_source`), so sign-ups,
// trial requests and reservations read per link. It's a campaign tag, never who you are: nothing else is kept.
const key = "atlaswork.source";
const keepDays = 30;
const part = (value: string | null) => value?.toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 32) ?? "";

/** The tag a link's query carries, or "" without `utm_source`: `source`, or `source:content`. */
export function tagOf(params: URLSearchParams) {
  const source = part(params.get("utm_source"));
  const content = part(params.get("utm_content"));
  return source ? content ? `${source}:${content}` : source : "";
}

/** This device's tag, or "" when it has none or it's older than 30 days. */
export function linkSource(now = Date.now()) {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? "null") as { source: string; at: number } | null;
    return kept && now - kept.at < keepDays * 864e5 ? kept.source : "";
  } catch {
    return "";
  }
}

/** Keeps the tag of the link that opened the app unless one is kept already, and takes the `utm_` part off the address. */
export function takeSource(location: Location, history: History, now = Date.now()) {
  const params = new URLSearchParams(location.search);
  const tag = tagOf(params);
  if (tag && !linkSource(now)) localStorage.setItem(key, JSON.stringify({ source: tag, at: now }));
  const utm = [...params.keys()].filter((name) => name.startsWith("utm_"));
  if (!utm.length) return;
  for (const name of utm) params.delete(name);
  history.replaceState(history.state, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
}

/** Records the tag on an account made in the last day; the database refuses older accounts and keeps the first tag. */
export function recordAccountSource(rpc: (name: string, body: object) => Promise<unknown>, createdAt: string | undefined, now = Date.now()) {
  const source = linkSource(now);
  if (!source || !createdAt || now - Date.parse(createdAt) > 864e5) return;
  void rpc("set_account_source", { source }).catch(() => {});
}
