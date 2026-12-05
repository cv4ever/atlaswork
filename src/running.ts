// What happens to a command (agents-design D86) between its card and its computer. Run comes from any device through
// the agent function (`createRunAsk`), which saves what `askRun` returns and queues a job for that computer; a
// full-write agent's command goes as it lands (`triedRuns`), unapproved, and runs only if that computer's own allow list
// has it. The helper relays the job to the desktop app, which runs it, and what it reports lands here through `ran`.
// Pure, so tests cover it; the function and the page share it.
import { atlasId } from "./model.ts";
import type { ChatMessage, Proposal, Thread, WorkspaceData } from "./model.ts";
import { act } from "./proposals.ts";
import { recordsIn } from "./records.ts";
import type { Records } from "./records.ts";

/** Your Run of the command `proposal` on `message` in `thread`. */
export type RunAsk = { thread: string; message: string; proposal: string };
/** What a command job asks its computer: the command, where it runs, and whether you approved it (else the allow list decides). */
export type RunJob = { proposal: string; command: string; folder?: string; approved: boolean };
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
export const jobOf = (proposal: Proposal & { run: Run }, approved: boolean): RunJob =>
  ({ proposal: proposal.id, command: proposal.run.command, ...proposal.run.folder && { folder: proposal.run.folder }, approved });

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
  return { thread: withProposal(thread, message.id, made), agentId, computer: run.computer, job: jobOf(made, true) };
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
 * The commands a reply to `replyTo` landed for its computer's allow list (a full-write agent's) that still need their
 * job: not among `earlier` messages, whose own landing asked for theirs.
 */
export const triedRuns = (thread: Thread, replyTo: string, earlier: readonly ChatMessage[] = []): RunMessage[] =>
  thread.messages.filter((message): message is RunMessage => message.replyTo === replyTo && message.proposal?.status === "pending"
    && !!message.proposal.run?.trying && !earlier.some((item) => item.id === message.id));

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
  return `The command \`${run.command}\` you proposed ran on ${run.computer.name} and ${ended}. It printed:\n\`\`\`\n${output || "(nothing)"}\n\`\`\`\n`
    + "Tell me in a few plain words what this means for what I asked. If another command would help, propose it.";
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
