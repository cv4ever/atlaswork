// What happens to a command (agents-design D86) between its card and its computer. Run comes from any device through
// the agent function (`createRunAsk`), which saves what `askRun` returns and queues a job for that computer; a
// full-write agent's command goes as it lands (`triedRuns`), unapproved, and runs only if that computer's own allow list
// has it. A routine's lands on the page or the routines function (D86 slice 4), which then asks for its job with
// `tried` (`tryRun`). The helper relays the job to the desktop app, which runs it, and what it reports lands here
// through `ran`. Pure, so tests cover it; the function and the page share it.
import { atlasId } from "./model.ts";
import type { ChatMessage, Proposal, Thread, WorkspaceData } from "./model.ts";
import { act } from "./proposals.ts";
import { recordsIn } from "./records.ts";
import type { Records } from "./records.ts";

/**
 * A device's passkey signature over an approval (D86 slice 3), as WebAuthn returns it, each part base64url: which
 * passkey, its authenticator data, the client data it signed (holding the challenge) and the signature.
 */
export type Signed = { credential: string; authenticator: string; client: string; signature: string };
/**
 * Your Run of the command `proposal` on `message` in `thread`, signed by this device once it approves commands; or,
 * with `tried`, the job a routine's command landed for its computer's allow list, which approves nothing.
 */
export type RunAsk = { thread: string; message: string; proposal: string; tried?: true; signed?: Signed };
/**
 * What a command job asks its computer: the command, where it runs, whether you approved it (else the allow list
 * decides), and your device's signature over that approval, which a computer that trusts a device requires.
 */
export type RunJob = { proposal: string; command: string; folder?: string; approved: boolean; signed?: Signed };
/**
 * What a computer reports: what the command printed and its exit code (none when it was stopped at its time limit),
 * that it isn't on that computer's allow list, or why it ran nothing.
 */
export type RunOutcome = { exit: number | null; output: string; ms: number; stopped?: true } | { unlisted: true } | { failed: string };
/** What your Run comes to: the thread to save, the job for its computer, which computer, and whose command it is. */
export type RunAsked = { thread: Thread; job: RunJob; computer: { id: string; name: string }; agentId: string };

type Run = NonNullable<Proposal["run"]>;
type RunMessage = ChatMessage & { proposal: Proposal & { run: Run } };

function runAt(data: WorkspaceData, at: { thread: string; message: string }, proposalId: string) {
  const thread = data.threads.find((item) => item.id === at.thread);
  const message = thread?.messages.find((item) => item.id === at.message);
  const proposal = message?.proposal;
  return thread && message && proposal?.id === proposalId && proposal.run ? { thread, message, proposal, run: proposal.run } : undefined;
}

const withProposal = (thread: Thread, messageId: string, proposal: Proposal): Thread =>
  ({ ...thread, messages: thread.messages.map((item) => item.id === messageId ? { ...item, proposal } : item) });

/** `run` without what the last ask left: that it was tried, off the list, or why it failed. */
const settled = ({ trying: _trying, unlisted: _unlisted, failed: _failed, ...run }: Run) => run;

/** The job a command's card asks its computer for. */
export const jobOf = (proposal: Proposal & { run: Run }, approved: boolean, signed?: Signed): RunJob =>
  ({ proposal: proposal.id, command: proposal.run.command, ...proposal.run.folder && { folder: proposal.run.folder }, approved, ...signed && { signed } });

/**
 * What a device signs to approve a command (D86 slice 3): the computer, the proposal, its folder and the command, so
 * the signature approves this order on this computer only (`text` in desktop/src-tauri/src/approve.rs says the same).
 */
export const approvalText = (computer: string, run: Pick<RunJob, "proposal" | "command" | "folder">) =>
  `atlaswork run\n${computer}\n${run.proposal}\n${run.folder ?? ""}\n${run.command}`;

/** The 8 digits a device and a computer both show for a device's key (`code` in approve.rs), so the person can match them. */
export async function approvalCode(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  const number = new DataView(hash.buffer).getUint32(0) % 100_000_000;
  return `${String(Math.floor(number / 10_000)).padStart(4, "0")} ${String(number % 10_000).padStart(4, "0")}`;
}

/**
 * Your Run of a command, from any device: admits it again (the agent may still run commands) and approves it, or asks
 * again for an approved one that couldn't run. Says when it `asked`, so a card waiting a day offers Try again. Returns
 * the thread to save and the job for its computer; throws the refusal, and then nothing changes.
 */
export function askRun(data: WorkspaceData, ask: RunAsk, now = new Date()): RunAsked {
  const at = runAt(data, ask, ask.proposal);
  if (!at) throw new Error("This command is no longer in the conversation.");
  const { thread, message, proposal, run } = at;
  const agentId = message.agentId ?? atlasId;
  if (run.done) throw new Error(`${run.computer.name} already ran it.`);
  if (proposal.status !== "pending" && proposal.status !== "applied") throw new Error("This command was turned down.");
  const approved = proposal.status === "pending" ? act(data, { ...message, proposal }, thread.attachedNoteId, "apply").proposal : proposal;
  const made = { ...approved, run: { ...settled(run), asked: now.toISOString() } };
  return { thread: withProposal(thread, message.id, made), agentId, computer: run.computer, job: jobOf(made, true, ask.signed) };
}

/**
 * What a computer reported for a command job, on its proposal: what it printed, which runs it; that it isn't on that
 * computer's allow list, so it waits for Run; or why it couldn't run, for Run or Try again. Undefined when the command
 * is no longer there.
 */
export function ran(data: WorkspaceData, at: { thread: string; message: string }, job: RunJob, outcome: RunOutcome): Thread | undefined {
  const found = runAt(data, at, job.proposal);
  if (!found) return undefined;
  const { thread, message, proposal, run } = found;
  const rest = settled(run);
  if ("unlisted" in outcome) return withProposal(thread, message.id, { ...proposal, run: { ...rest, unlisted: true } });
  if ("failed" in outcome) return withProposal(thread, message.id, { ...proposal, run: { ...rest, failed: outcome.failed } });
  return withProposal(thread, message.id, { ...proposal, status: "applied", run: { ...rest, done: outcome } });
}
/**
 * The commands a landing posted for their computer's allow list (a full-write agent's) that still need their job: the
 * ones `mine` picks (a reply to one message, a routine's post), not among `earlier` messages, whose own landing asked
 * for theirs.
 */
export const triedRuns = (thread: Thread, mine: (message: ChatMessage) => boolean, earlier: readonly ChatMessage[] = []): RunMessage[] =>
  thread.messages.filter((message): message is RunMessage => mine(message) && message.proposal?.status === "pending"
    && !!message.proposal.run?.trying && !earlier.some((item) => item.id === message.id));

/**
 * The job a routine's command asks its computer for, unapproved, so only that computer's allow list lets it run (D86
 * slice 4): only while it still waits on that list, never approved, run, off the list or failed. Throws why not.
 */
export function tryRun(data: WorkspaceData, ask: RunAsk): Omit<RunAsked, "thread"> {
  const at = runAt(data, ask, ask.proposal);
  if (!at) throw new Error("This command is no longer in the conversation.");
  const { message, proposal, run } = at;
  if (proposal.status !== "pending" || !run.trying) throw new Error("This command doesn't wait on an allow list.");
  return { agentId: message.agentId ?? atlasId, computer: run.computer, job: jobOf({ ...proposal, run }, false) };
}

/**
 * Run of a command from this page, through the agent function (`agent`, the signed-in backend's): returns the records
 * it wrote for the page to take in, or throws its refusal.
 */
export const createRunAsk = (agent: (body: string) => Promise<Response>) => async (ask: RunAsk): Promise<Records> => {
  const response = await agent(JSON.stringify({ run: ask }));
  const answer = await response.json().catch(() => null) as { records?: unknown; error?: unknown } | null;
  const records = recordsIn(answer?.records);
  if (response.ok && records) return records;
  throw new Error(typeof answer?.error === "string" ? answer.error : "Couldn't reach your account. Try again.");
};

/** What a request holds (4,000 characters, `limits.request`) less the words around the output. */
const readRoom = 3_600;

/**
 * What its agent is handed once a command ran (D86 slice 2): how it ended and what it printed, the start and the end
 * when it's long, with what to do next. It goes as a message the app writes, so the chat's history carries it.
 */
export function runReadRequest(run: NonNullable<Proposal["run"]>): string {
  const done = run.done!;
  const room = readRoom - run.command.length - run.computer.name.length;
  const output = done.output.length <= room ? done.output
    : `${done.output.slice(0, room / 2)}\n… (${done.output.length - room} characters left out) …\n${done.output.slice(-room / 2)}`;
  const ended = done.stopped ? "was stopped after 2 minutes" : `ended with exit code ${done.exit ?? "unknown"}`;
  // The computer blanks what looks like a secret before output leaves it (`desktop/src-tauri/src/secrets.rs`).
  const hidden = output.includes("[hidden]") ? "[hidden] marks a secret the computer blanked; never ask me for it.\n" : "";
  return `The command \`${run.command}\` you proposed ran on ${run.computer.name} and ${ended}. It printed:\n\`\`\`\n${output || "(nothing)"}\n\`\`\`\n`
    + hidden + "Tell me in a few plain words what this means for what I asked. If another command would help, propose it.";
}

/**
 * The command on `message` whose output its agent hasn't read yet, once it ran: one per command, never one the chat
 * already handed over.
 */
export function unreadRun(thread: Thread, messageId: string): (Proposal & { run: Run }) | undefined {
  const proposal = thread.messages.find((message) => message.id === messageId)?.proposal;
  return proposal?.run?.done && !proposal.run.read && !thread.messages.some((message) => message.reads === proposal.id)
    ? proposal as Proposal & { run: Run } : undefined;
}

/**
 * Whether a computer's allow list lets `command` run without your Run, as the app decides it (`allowed` in
 * `desktop/src-tauri/src/run.rs`): it chains nothing and is an entry, or an entry followed by more words.
 */
export function onAllowList(command: string, allow: readonly string[]): boolean {
  if (chains(command)) return false;
  const plain = (text: string) => text.trim().split(/\s+/).join(" ").toLowerCase();
  const asked = plain(command);
  return allow.map(plain).some((entry) => !!entry && (asked === entry || asked.startsWith(`${entry} `)));
}

/** Whether a command does more than one thing, so no allow list entry may hold it (`chained` in `run.rs`). */
export const chains = (command: string) => /[;&|<>`{}\n\r]/.test(command) || command.includes("$(") || command.includes("@(");
