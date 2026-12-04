// Interest in Pro by link, as Markdown (launch plan step 2): what the admin page's Interest in Pro part shows, for the
// weekly mail to marketing. No email addresses: links, counts and trial waits only.
// Run from the repo: WORKBENCH_SUPABASE_SECRET_KEY=… node --experimental-strip-types dev/admin/report.ts [days]
import { readFileSync } from "node:fs";
import { readOps } from "./ops.ts";

const days = Number(process.argv[2] ?? 7);
const base = /^VITE_SUPABASE_URL=(.*)$/m.exec(readFileSync(".env.production", "utf8"))![1].trim();
const report = await readOps(base, process.env.WORKBENCH_SUPABASE_SECRET_KEY, days);
if (!report.configured) throw new Error("Set WORKBENCH_SUPABASE_SECRET_KEY.");
if (!report.interest.ok) throw new Error(report.interest.error);
const { requests, reserved, reservedWeek, bySource } = report.interest.value;
const waiting = requests.filter((row) => !row.started).length;
const lines = [
  `Interest in Pro, read ${report.read.slice(0, 16).replace("T", " ")} UTC.`, "",
  `- Trial requests: ${requests.length} (${waiting} waiting to start)`,
  `- Founding years reserved: ${reserved} (${reservedWeek} in the last 7 days)`, "",
  `Per link (accounts, own models, trial requests, trials started and reservations since the start; demo, first run and finished over ${days} days):`, "",
  ...bySource.map((row) => `- ${row.source}: ${row.signups} accounts, ${row.ownModel} own models, ${row.requested} asked for the trial, ${row.started} started, `
    + `${row.reserved} reserved; demo ${row.counts.demo_opened ?? 0}, first run ${row.counts.onboarding_shown ?? 0}, finished ${row.counts.onboarding_finished ?? 0}`),
];
console.log(lines.join("\n"));
