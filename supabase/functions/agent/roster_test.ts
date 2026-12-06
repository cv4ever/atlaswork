import assert from "node:assert/strict";
import { parseSnapshot, runTool } from "./logic.ts";
import type { Snapshot } from "./logic.ts";
import { systemPrompt } from "./prompt.ts";
import { rosterOf, statusOf, statusText, withRoster } from "./roster.ts";
import { toolsFor } from "./tools.ts";

const GB = 1024 ** 3;
const now = Date.parse("2026-12-05T12:00:00Z");
const report = { memory: { total: 16 * GB, free: 4 * GB }, drives: [{ name: "C:", total: 500 * GB, free: 125 * GB }, { name: "D:", total: 64 * GB, free: 0 }], cores: 8,
  uptime: 3 * 86_400 };
const rows = [
  { id: "1", name: "Office PC", search: true, tidy: false, commands: true, last_seen: "2026-12-05T11:59:50Z", stats: report, stats_at: "2026-12-05T11:57:00Z" },
  { id: "2", name: "Laptop", search: false, tidy: false, commands: false, last_seen: "2026-12-03T18:20:00Z", stats: null, stats_at: null },
];
// An agent with no permissions at all: what it sees here, every agent sees.
const plain: Snapshot = {
  agent: { name: "Keeper", role: "Home", instructions: "", warmth: "Even", detail: "Brief" },
  tools: [], commands: [], places: ["Home"], notes: [], tasks: [], history: [], request: "Free disk space on all my computers?", today: "2026-12-05", zone: "Europe/Lisbon",
};
const call = (args: Record<string, unknown>) => ({ id: "c1", type: "function" as const, function: { name: "computer_status", arguments: JSON.stringify(args) } });

Deno.test("every agent sees every computer, whatever its switches, and may read their status (D88)", () => {
  const listed = withRoster(plain, rows, now);
  assert.deepEqual(listed.computers?.map(({ name, on, lets }) => [name, on, lets]), [["Office PC", true, ["search", "commands"]], ["Laptop", false, []]]);
  const prompt = systemPrompt(listed);
  assert.match(prompt, /Office PC \(on; agents may search its files and run commands\); Laptop \(off, last seen 3 Dec, 18:20; nothing turned on for agents\)/,
    "both computers, the one with nothing on too, on the person's clock");
  assert.match(prompt, /never ask the person which computers they have/);
  assert.ok(toolsFor(listed).some((tool) => tool.function.name === "computer_status"), "the status tool needs no permission");
  assert.ok(!toolsFor(plain).some((tool) => tool.function.name === "computer_status"), "without a computer there's nothing to read");
  assert.doesNotMatch(systemPrompt(plain), /computers in Atlaswork/);
  assert.equal(withRoster(plain, [], now).computers, undefined);
});

Deno.test("the computers' card is offered only while there's a computer, once its status was read (D90)", () => {
  const card = { name: "show_computers", shows: true, after: "computer_status", description: "Show the computers.", progress: "Bringing your computers here", prompt: "",
    args: { computers: { description: "Names.", list: { max: 20 } } } };
  const asked: Snapshot = { ...plain, commands: [card] };
  assert.deepEqual(withRoster(asked, rows, now).commands.map((command) => command.name), ["show_computers"]);
  assert.deepEqual(withRoster(asked, [], now).commands, [], "with no computer there's nothing to show");
});

Deno.test("the status reads in plain figures, for every computer or the one named, and says what's missing (D88)", () => {
  const listed = withRoster(plain, rows, now);
  const all = runTool(listed, call({ computer: null }), {});
  assert.match(all, /^Office PC: on now\. Its report from 5 Dec, 11:57 \([^)]+ ago\): memory 12\.0 GB used of 16\.0 GB \(75%\), 4\.0 GB free; drive C: 125\.0 GB free of 500\.0 GB \(25% free\), drive D: 0\.0 GB free of 64\.0 GB \(0% free\); 8 processor cores; running 3 days since it started\.$/m);
  assert.match(all, /^Laptop: off, last seen 3 Dec, 18:20\. It hasn't reported its status/m);
  const one = statusText(listed.computers, " laptop ", now, "UTC");
  assert.ok(one.startsWith("Laptop:") && !one.includes("Office PC"), "a name picks that one, in any case");
  assert.match(statusText(listed.computers, "Server", now), /No computer is named Server; the person's computers are Office PC and Laptop\./);
  assert.match(statusText(undefined, null, now), /no computers in Atlaswork yet/);
});

Deno.test("a status report and a stored list are kept only whole; a browser's list is replaced (D88)", () => {
  assert.deepEqual(statusOf(report), report);
  for (const bad of [{ ...report, drives: [{ name: "C:\\Windows", total: 1, free: 0 }] }, { ...report, memory: { total: 1, free: 2 } }, { ...report, cores: -1 },
    { ...report, drives: Array.from({ length: 27 }, () => report.drives[0]) }, [report], null]) {
    assert.equal(statusOf(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
  assert.equal(rosterOf([{ ...rows[0], stats: { ...report, cores: "8" } }], now)[0].status, undefined, "a malformed report is left out, the computer isn't");
  const listed = withRoster(plain, rows, now);
  assert.deepEqual(parseSnapshot(JSON.stringify(listed))?.computers, listed.computers, "a stored job keeps the list");
  assert.equal(parseSnapshot(JSON.stringify({ ...listed, computers: [{ name: "PC", on: true, lets: ["run anything"] }] })), null);
  assert.equal(parseSnapshot(JSON.stringify({ ...listed, computers: [{ name: "PC", on: true, lets: [], status: { ...report } }] })), null, "a status says when it came");
  assert.deepEqual(withRoster({ ...listed, computers: [{ name: "Fake", on: true, lets: ["commands"] }] }, rows, now).computers, listed.computers);
});
