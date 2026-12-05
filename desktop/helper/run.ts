// A command job on this computer (agents-design D86). The helper stays read-only: it hands the command to the desktop
// app on its stdout (app.ts), which checks this computer's switch and, for a command nobody approved, its allow list,
// then runs it and answers on stdin; the helper reports that to the agent function, which lands it on the command's
// card. No disk access here, so tests cover it.
import { requestText } from "../../supabase/functions/agent/jobs.ts";
import { runJobOf, runOutcomeOf } from "../../supabase/functions/agent/shell.ts";
import type { RunJob, RunOutcome } from "../../src/running.ts";
import { relay } from "./app.ts";
import type { Claimed, Server } from "./job.ts";

/** How long the helper waits for the app: it stops a command after 2 minutes, then answers. */
export const runAnswerMs = 150_000;

/** The app, as the helper reaches it: one command job's order, and what came of it. */
export type RunApp = (job: string, order: RunJob) => Promise<RunOutcome>;

/** Runs a command job through the app and reports what came of it; returns what happened, for the log, never the output. */
export async function runCommand(job: Claimed, server: Server, app: RunApp): Promise<string> {
  const order = runJobOf(requestText(job.request));
  const outcome: RunOutcome = order
    ? await app(job.id, order).catch(() => ({ failed: "The Atlaswork app on this computer didn't answer. Try again." }))
    : { failed: "Its request couldn't be read on this computer. Ask again." };
  await server.ran(job.id, outcome);
  if ("failed" in outcome) return "command failed";
  if ("unlisted" in outcome) return "command not on the allow list";
  return outcome.exit === null ? `command stopped after ${Math.round(outcome.ms / 1000)} s` : `command ended with ${outcome.exit}`;
}

/** The app on the helper's pipes for commands: `{"run": …}` out, and `{"ran": {"job": …, …}}` back on stdin. */
export const runAppOn = (write: (line: string) => void, ms = runAnswerMs): { ask: RunApp; heard(value: unknown): void } =>
  relay<RunJob, RunOutcome>(write, "run", runOutcomeOf, ms);
