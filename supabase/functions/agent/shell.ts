// Commands on a computer (agents-design D86): the rules the browser's `run_command` command (src/commands/run.ts), the
// agent function and a computer's helper share. A command is one PowerShell line an agent proposes on one of the
// account's computers whose commands are on, with a working folder and why. Run, or a full-write agent's command as it
// lands, is a job for that computer (src/running.ts); the desktop app there checks its own allow list and runs it
// (desktop/src-tauri/src/run.rs). These shape what goes there and back. No Deno or browser APIs, so tests cover it.
import type { RunAsk, RunJob, RunOutcome, Signed } from "../../../src/running.ts";
import type { Snapshot } from "./contract.ts";
import { isRecord } from "./validate.ts";

/** The longest command, folder and reason, and the most output a card keeps (the app sends at most that much). */
export const runLimits = { command: 1_000, folder: 400, why: 200, output: 8_000 };

const isText = (value: unknown, most: number): value is string => typeof value === "string" && value.length > 0 && value.length <= most;

/** A device's signature over an approval (D86 slice 3), each part base64url and bounded, or undefined. */
const signedOf = (value: unknown): Signed | undefined => {
  const part = (text: unknown, most: number) => isText(text, most) && /^[A-Za-z0-9_-]+$/.test(text);
  return isRecord(value) && part(value.credential, 400) && part(value.authenticator, 400) && part(value.client, 2_000) && part(value.signature, 200)
    ? { credential: value.credential as string, authenticator: value.authenticator as string, client: value.client as string, signature: value.signature as string }
    : undefined;
};

/** Your Run of a command from a page, signed or not, or its ask for a routine's command job (`tried`), or null. */
export const runAskOf = (value: unknown): RunAsk | null => {
  if (!isRecord(value) || !isText(value.thread, 200) || !isText(value.message, 200) || !isText(value.proposal, 200)) return null;
  const signed = signedOf(value.signed);
  if ((value.tried !== undefined && value.tried !== true) || (value.signed !== undefined && !signed)) return null;
  return { thread: value.thread, message: value.message, proposal: value.proposal, ...value.tried && { tried: true as const }, ...signed && { signed } };
};

/** The run ask a request body carries (`{"run": …}`), or null for any other body. */
export function runAskIn(text: string): RunAsk | null {
  if (!text.startsWith('{"run":')) return null;
  try {
    const body = JSON.parse(text) as unknown;
    return isRecord(body) ? runAskOf(body.run) : null;
  } catch {
    return null;
  }
}

/** A command job's request as stored (its JSON text), with the approval's signature it carries, or null. */
export function runJobOf(text: string): RunJob | null {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return null; }
  if (!isRecord(value)) return null;
  const signed = signedOf(value.signed);
  return isText(value.proposal, 200) && isText(value.command, runLimits.command) && typeof value.approved === "boolean"
    && (value.folder === undefined || isText(value.folder, runLimits.folder)) && (value.signed === undefined || !!signed)
    ? { proposal: value.proposal, command: value.command, ...value.folder !== undefined && { folder: value.folder as string }, approved: value.approved,
      ...signed && { signed } }
    : null;
}

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

/** What a computer reports for a command job, or null: what it printed and how it ended, that it's off the list, or why it ran nothing. */
export function runOutcomeOf(value: unknown): RunOutcome | null {
  if (!isRecord(value)) return null;
  if (isText(value.failed, 600)) return { failed: value.failed };
  if (value.unlisted === true) return { unlisted: true };
  return typeof value.output === "string" && value.output.length <= runLimits.output && (value.exit === null || Number.isInteger(value.exit))
    && isCount(value.ms) && (value.stopped === undefined || typeof value.stopped === "boolean")
    ? { exit: value.exit as number | null, output: value.output, ms: value.ms, ...value.stopped === true && { stopped: true as const } } : null;
}

/**
 * The browser offers `run_command` to any agent with Run commands on; it stays only for the account's computers with
 * commands on (`names`), which become its choices, so the service never asks a computer for what it hasn't turned on
 * (R12). Without any, it goes, and `noRuns` tells the agent so it says it can't rather than pretend; `quiet` (a chat
 * that works on no computer, D86 slice 2) drops it without that, since the prompt says so already.
 */
export function withRuns(snapshot: Snapshot, names: readonly string[], quiet = false): Snapshot {
  const offered = snapshot.commands.some((command) => command.name === "run_command");
  if (!offered) return snapshot;
  if (!names.length) return { ...snapshot, commands: snapshot.commands.filter((command) => command.name !== "run_command"), noRuns: quiet ? undefined : true };
  return { ...snapshot, noRuns: undefined, commands: snapshot.commands.map((command) => command.name !== "run_command" || !command.args.computer ? command
    : { ...command, args: { ...command.args, computer: { ...command.args.computer, oneOf: [...names] } } }) };
}
