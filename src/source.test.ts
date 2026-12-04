// The link a visit came from (source.ts): a tag the database accepts whatever a link carries, the first link winning
// for 30 days, and the address left without its `utm_` part.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { linkSource, tagOf, takeSource } from "./source.ts";

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  globalThis.localStorage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) } as Storage;
});
const visit = (search: string) => {
  const replaced: string[] = [];
  takeSource({ search, pathname: "/", hash: "" } as Location, { state: null, replaceState: (_: unknown, __: string, url: string) => void replaced.push(url) } as History, 0);
  return replaced;
};

test("a link's tag keeps only what the database's format allows", () => {
  assert.equal(tagOf(new URLSearchParams("utm_source=HN&utm_content=Show%20HN!")), "hn:showhn");
  assert.equal(tagOf(new URLSearchParams(`utm_source=${"x".repeat(50)}`)), "x".repeat(32));
  assert.equal(tagOf(new URLSearchParams("utm_content=hero")), "", "content without a source is no tag");
  assert.equal(tagOf(new URLSearchParams("utm_source=%3Cscript%3E")), "script");
});

test("the first link wins for 30 days, and the address loses its utm_ part only", () => {
  assert.deepEqual(visit("?utm_source=dm&utm_content=family&do=pro"), ["/?do=pro"]);
  visit("?utm_source=linkedin");
  assert.equal(linkSource(0), "dm:family");
  assert.equal(linkSource(31 * 864e5), "", "an old tag is forgotten");
  assert.deepEqual(visit("?demo"), [], "an address without utm_ stays as it is");
});
