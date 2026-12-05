// A tidy job on this computer (agents-design D79). The helper stays read-only: it hands the moves, or the Undo, to the
// desktop app on its stdout, which checks and makes them, waits for what the app did on its stdin, and reports that to
// the agent function, which lands it on the tidy's card. No disk access here, so tests cover it.
import { requestText } from "../../supabase/functions/agent/jobs.ts";
import { tidyJobOf, tidyOutcomeOf } from "../../supabase/functions/agent/tidy.ts";
import type { TidyJob, TidyOutcome } from "../../src/tidying.ts";
import { relay } from "./app.ts";
import type { Claimed, Server } from "./job.ts";

/** How long the helper waits for the app to make the moves. */
export const answerMs = 120_000;

/** The app, as the helper reaches it: one tidy job's order, and what the app did with it. */
export type App = (job: string, order: TidyJob) => Promise<TidyOutcome>;

/** Runs a tidy job through the app and reports what came of it; returns what happened, for the log. */
export async function runTidy(job: Claimed, server: Server, app: App): Promise<string> {
  const order = tidyJobOf(requestText(job.request));
  const outcome: TidyOutcome = order
    ? await app(job.id, order).catch(() => ({ failed: "The Atlaswork app on this computer didn't answer. Try again." }))
    : { failed: "Its request couldn't be read on this computer. Ask again." };
  await server.tidied(job.id, outcome);
  if ("failed" in outcome) return "tidy failed";
  return `${order!.undo ? "put back" : "moved"} ${outcome.results.filter((result) => !result.failed).length} of ${outcome.results.length}`;
}

/**
 * The app on the helper's pipes for tidies (app.ts): a job's order goes out as `{"tidy": …}` and its answer comes back
 * in a stdin line `{"tidied": {"job": …, …}}`.
 */
export const appOn = (write: (line: string) => void, ms = answerMs): { ask: App; heard(value: unknown): void } =>
  relay<TidyJob, TidyOutcome>(write, "tidy", tidyOutcomeOf, ms);
