// The account's computers as every agent sees them (agents-design D88): the prompt lists them all, so no agent asks the
// person which computers there are, and `computer_status` reads what each one's desktop app last reported (free space
// per drive, memory, cores, time since start), so a question about them runs nothing on any computer. What an agent may
// do on one stays behind that computer's own switches and the agent's permissions (D78, D79, D86). The desktop helper
// checks a report with `statusOf` before sending it. No Deno or browser APIs, so tests cover it.
import type { ComputerSeen, Snapshot, Status } from "./contract.ts";
import { searchLimits } from "./searches.ts";

/** How often a computer reports its status, and the most drives and computers kept. */
export const statusLimits = { every: 5 * 60_000, drives: 26, computers: 20 };

/** A computer's row as the functions read it with the service role. */
export type ComputerRow = {
  id: string; name: string; search?: boolean; tidy?: boolean; commands?: boolean; last_seen?: string | null; stats?: unknown; stats_at?: string | null;
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isTime = (value: unknown): value is string => typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
/** A Windows drive ("C:") or, for a Linux helper, a mount point. */
const driveName = /^([A-Z]:|\/[\w./-]{0,60})$/;
const kinds = ["search", "tidy", "commands"] as const;

/** A status report when it has exactly the expected shape, rebuilt from its checked fields, or null. */
export function statusOf(value: unknown): Status | null {
  if (!isObject(value) || !isObject(value.memory) || !Array.isArray(value.drives) || value.drives.length > statusLimits.drives) return null;
  const { memory, cores, uptime } = value;
  if (!isCount(memory.total) || !isCount(memory.free) || memory.free > memory.total || !isCount(cores) || !isCount(uptime)) return null;
  const drives = value.drives.flatMap((drive) => isObject(drive) && typeof drive.name === "string" && driveName.test(drive.name)
    && isCount(drive.total) && isCount(drive.free) && drive.free <= drive.total ? [{ name: drive.name, total: drive.total, free: drive.free }] : []);
  return drives.length === value.drives.length ? { memory: { total: memory.total, free: memory.free }, drives, cores, uptime } : null;
}

/** A computer as a stored request carries it, rebuilt from its checked fields, or null. */
export function seenOf(value: unknown): ComputerSeen | null {
  if (!isObject(value) || typeof value.name !== "string" || !value.name || value.name.length > 80 || typeof value.on !== "boolean"
    || (value.seen !== undefined && !isTime(value.seen)) || !Array.isArray(value.lets)) return null;
  const listed: unknown[] = value.lets;
  const lets = kinds.filter((kind) => listed.includes(kind));
  if (lets.length !== listed.length) return null;
  const reported = value.status;
  const at = isObject(reported) && isTime(reported.at) ? reported.at : undefined;
  const status = at ? statusOf(reported) : null;
  if (reported !== undefined && !status) return null;
  return { name: value.name, on: value.on, ...isTime(value.seen) && { seen: value.seen }, lets, ...status && at && { status: { ...status, at } } };
}

/** The account's computers as agents see them at `now`, oldest first: on when one asked for work in the last half minute. */
export function rosterOf(rows: ComputerRow[], now: number): ComputerSeen[] {
  return rows.slice(0, statusLimits.computers).map((row) => {
    const seen = row.last_seen ? Date.parse(row.last_seen) : NaN, at = row.stats_at ? Date.parse(row.stats_at) : NaN;
    const status = Number.isFinite(at) ? statusOf(row.stats) : null;
    return { name: row.name, on: now - seen <= searchLimits.seen, ...Number.isFinite(seen) && { seen: new Date(seen).toISOString() },
      lets: kinds.filter((kind) => row[kind] === true), ...status && { status: { ...status, at: new Date(at).toISOString() } } };
  });
}

/**
 * `snapshot` with the account's computers (D88), replacing any a browser sent; none when the account has none, and then
 * no command that waits for their status either (show_computers, D90), since there is nothing to show.
 */
export function withRoster(snapshot: Snapshot, rows: ComputerRow[], now: number): Snapshot {
  const computers = rosterOf(rows, now);
  return computers.length ? { ...snapshot, computers }
    : { ...snapshot, computers: undefined, commands: snapshot.commands.filter((command) => command.after !== "computer_status") };
}

/** "Office PC, Laptop and Old PC". */
const joined = (items: string[]) => items.join(", ").replace(/, ([^,]*)$/, " and $1");
/** "3 Dec, 18:20" on the person's clock. */
const when = (iso: string, zone = "UTC") => new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "numeric", month: "short", hour: "2-digit",
  minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;
const share = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;
const span = (ms: number) => ms < 90 * 60_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : ms < 48 * 3_600_000 ? `${Math.round(ms / 3_600_000)} h`
  : `${Math.round(ms / 86_400_000)} days`;
const letsOf = (lets: ComputerSeen["lets"]) => lets.length
  ? `agents may ${joined(lets.map((kind) => ({ search: "search its files", tidy: "tidy them", commands: "run commands" })[kind]))}` : "nothing turned on for agents";

/** The prompt's list of every computer (D88): "Office PC (on; agents may search its files and run commands); Laptop (off, last seen 3 Dec, 18:20; …)". */
export const rosterLine = (computers: ComputerSeen[], zone?: string) => computers.map((computer) =>
  `${computer.name} (${computer.on ? "on" : computer.seen ? `off, last seen ${when(computer.seen, zone)}` : "off, never seen"}; ${letsOf(computer.lets)})`).join("; ");

/** What `computer_status` answers about one computer at `now`. */
function statusLine(computer: ComputerSeen, now: number, zone?: string) {
  const state = `${computer.name}: ${computer.on ? "on now" : computer.seen ? `off, last seen ${when(computer.seen, zone)}` : "never seen"}.`;
  const status = computer.status;
  if (!status) return `${state} It hasn't reported its status: its desktop app is older than that and updates itself.`;
  const { memory, drives } = status, used = memory.total - memory.free;
  return `${state} Its report from ${when(status.at, zone)} (${span(Math.max(0, now - Date.parse(status.at)))} ago): memory ${gb(used)} used of ${gb(memory.total)}`
    + ` (${share(used, memory.total)}%), ${gb(memory.free)} free; ${drives.length ? drives.map((drive) =>
      `drive ${drive.name} ${gb(drive.free)} free of ${gb(drive.total)} (${share(drive.free, drive.total)}% free)`).join(", ") : "no fixed drives"}`
    + `; ${status.cores} processor cores; running ${span(status.uptime * 1000)} since it started.`;
}

/**
 * `computer_status` (D88): every computer's last report, or the one `asked` names. What it reads came from the
 * computers themselves; nothing runs on them.
 */
export function statusText(computers: ComputerSeen[] | undefined, asked: unknown, now: number, zone?: string): string {
  const all = computers ?? [];
  if (!all.length) return "The person has no computers in Atlaswork yet: the desktop app adds one. Say so.";
  const name = typeof asked === "string" ? asked.trim().toLowerCase() : "";
  const wanted = name ? all.filter((computer) => computer.name.toLowerCase() === name) : all;
  if (!wanted.length) return `No computer is named ${String(asked).slice(0, 80)}; the person's computers are ${joined(all.map((computer) => computer.name))}.`;
  return wanted.map((computer) => statusLine(computer, now, zone)).join("\n");
}
