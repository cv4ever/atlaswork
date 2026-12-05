import test from "node:test";
import assert from "node:assert/strict";
import { proposalOf } from "./commands.ts";
import type { Agent, ChatMessage, Proposal, Thread, WorkspaceData } from "./model.ts";
import { act, land } from "./proposals.ts";
import { askRun, createRunAsk, ran, triedRuns } from "./running.ts";
import { normalize } from "./workspace.ts";

const office = { id: "5d2f1c3a-0b1e-4c2d-9e8f-7a6b5c4d3e2f", name: "Office PC" };
const at = { thread: "agent:keeper", message: "a1" };
const now = new Date("2026-12-05T10:05:00.000Z");

/** A chat where an agent allowed to run commands (D86) answered "m1" with `git status` on Office PC, landed by its write mode. */
function chat(writeMode: Agent["writeMode"], args: Record<string, unknown> = { computer: "office pc", command: "git status", folder: "C:\\dev\\app", why: "See what changed" }) {
  const data = normalize(null).data;
  const agent: Agent = { ...data.agents[0], id: "keeper", name: "Keeper", writeMode, tools: { "run-commands": true } };
  data.agents.push(agent);
  const proposal = proposalOf({ data, agent, land: { threadId: at.thread, messageId: "m1" }, runs: [office] }, { command: "run_command", args });
  const asked: ChatMessage = { id: "m1", role: "user", text: "What changed in my app?", at: "2026-12-05T09:59:00.000Z" };
  const replies = proposal ? land({ data, reply: { text: "Let's look.", proposal }, agentId: agent.id }).messages.map((said, index): ChatMessage =>
    ({ ...said, id: `a${index + 1}`, role: "agent", agentId: agent.id, replyTo: "m1", at: "2026-12-05T10:00:00.000Z" })) : [];
  const thread: Thread = { id: at.thread, messages: [asked, ...replies], read: 0, attachedNoteId: null };
  data.threads.push(thread);
  return { data, proposal: replies[0]?.proposal, text: replies[0]?.text };
}
const withThread = (data: WorkspaceData, thread: Thread) => ({ ...data, threads: data.threads.map((item) => item.id === thread.id ? thread : item) });
const runOf = (thread: Thread) => thread.messages.find((message) => message.id === at.message)!.proposal!;

test("a command lands bound to the computer it names, and only to one of the account's with commands on (D86)", () => {
  const { proposal } = chat("propose");
  assert.deepEqual(proposal?.run, { computer: office, command: "git status", folder: "C:\\dev\\app", why: "See what changed" });
  assert.equal(chat("propose", { computer: "Laptop", command: "git status", why: "x" }).proposal, undefined, "a computer without commands on gets none");
  assert.equal(chat("propose", { computer: "Office PC", command: "git status\nRemove-Item x", why: "x" }).proposal, undefined, "nor a second line");
});

test("a propose-only agent's command waits for Run; a full-write agent's goes to its computer's allow list first (D86)", () => {
  const asking = chat("propose");
  assert.equal(asking.proposal?.status, "pending");
  assert.equal(asking.proposal?.run?.trying, undefined);
  assert.match(asking.text ?? "", /Nothing runs until you approve/);
  const proactive = chat("full");
  assert.equal(proactive.proposal?.status, "pending", "it never lands as applied: nothing ran yet");
  assert.equal(proactive.proposal?.run?.trying, true);
  assert.match(proactive.text ?? "", /if it's on that computer's allow list/);
  assert.deepEqual(triedRuns(proactive.data.threads.at(-1)!, (message) => message.replyTo === "m1").map((message) => message.id), ["a1"]);
  assert.deepEqual(triedRuns(proactive.data.threads.at(-1)!, (message) => message.replyTo === "m1", proactive.data.threads.at(-1)!.messages), [], "not one an earlier landing queued");
  assert.deepEqual(triedRuns(asking.data.threads.at(-1)!, (message) => message.replyTo === "m1"), [], "nor a propose-only agent's");
});

test("off the allow list it waits for Run, which approves it from any device and asks the computer again, approved (D86)", () => {
  const { data, proposal } = chat("full");
  const tried = ran(data, at, { proposal: proposal!.id, command: "git status", approved: false }, { unlisted: true })!;
  assert.deepEqual([runOf(tried).status, runOf(tried).run?.trying, runOf(tried).run?.unlisted], ["pending", undefined, true]);
  const asked = askRun(withThread(data, tried), { ...at, proposal: proposal!.id }, now);
  assert.equal(runOf(asked.thread).status, "applied");
  assert.deepEqual([runOf(asked.thread).run?.unlisted, runOf(asked.thread).run?.asked], [undefined, now.toISOString()]);
  assert.deepEqual(asked.job, { proposal: proposal!.id, command: "git status", folder: "C:\\dev\\app", approved: true });
  assert.deepEqual([asked.computer, asked.agentId], [office, "keeper"]);
  const lost = withThread({ ...data, agents: data.agents.map((agent) => agent.id === "keeper" ? { ...agent, tools: {} } : agent) }, tried);
  assert.throws(() => askRun(lost, { ...at, proposal: proposal!.id }), "an agent that lost Run commands can't have it run");
});

test("what it printed lands on the card once, a failure offers Try again, and a command can't be undone (D86)", () => {
  const { data, proposal } = chat("propose");
  const asked = askRun(data, { ...at, proposal: proposal!.id }, now);
  const done = ran(withThread(data, asked.thread), at, asked.job, { exit: 1, output: "fatal: not a git repository", ms: 140 })!;
  assert.deepEqual(runOf(done).run?.done, { exit: 1, output: "fatal: not a git repository", ms: 140 });
  assert.throws(() => askRun(withThread(data, done), { ...at, proposal: proposal!.id }), /already ran it/);
  const failed = ran(withThread(data, asked.thread), at, asked.job, { failed: "Commands are off on this computer." })!;
  assert.deepEqual([runOf(failed).status, runOf(failed).run?.failed], ["applied", "Commands are off on this computer."]);
  const again = askRun(withThread(data, failed), { ...at, proposal: proposal!.id }, now);
  assert.equal(runOf(again.thread).run?.failed, undefined, "Try again clears why it failed");
  const message = { agentId: "keeper", proposal: runOf(done) as Proposal };
  assert.throws(() => act(withThread(data, done), message, null, "undo"), /can't be undone/);
  assert.equal(ran(data, at, { ...asked.job, proposal: "other" }, { unlisted: true }), undefined, "a command no longer there lands nothing");
});

test("the page's Run goes to the agent function and takes back the records it wrote, or its refusal (D86)", async () => {
  const bodies: string[] = [];
  const ask = createRunAsk(async (body) => {
    bodies.push(body);
    return bodies.length === 1 ? Response.json({ records: { puts: [["thread:t", {}]], deletes: [] } }) : Response.json({ error: "Commands are off on Office PC." }, { status: 409 });
  });
  assert.deepEqual(await ask({ ...at, proposal: "p" }), { puts: [["thread:t", {}]], deletes: [] });
  assert.deepEqual(JSON.parse(bodies[0]), { run: { ...at, proposal: "p" } });
  await assert.rejects(ask({ ...at, proposal: "p" }), /Commands are off on Office PC/);
});

test("what a command printed goes to its agent once, cut to fit a request, the start and the end kept (D86 slice 2)", async () => {
  const { runReadRequest, unreadRun } = await import("./running.ts");
  const run = { computer: office, command: "pnpm test", why: "Run the tests" };
  const short = runReadRequest({ ...run, done: { exit: 1, output: "1 failed, 341 passed", ms: 4100 } });
  assert.match(short, /`pnpm test` you proposed ran on Office PC and ended with exit code 1/);
  assert.match(short, /1 failed, 341 passed/);
  const long = runReadRequest({ ...run, done: { exit: 0, output: `FIRST ${"x".repeat(7000)} LAST`, ms: 9000 } });
  assert.ok(long.length <= 4000, `a request holds 4,000 characters: ${long.length}`);
  assert.ok(long.includes("FIRST") && long.includes("LAST") && long.includes("characters left out"));
  assert.match(runReadRequest({ ...run, done: { exit: null, output: "", ms: 120000, stopped: true } }), /was stopped after 2 minutes[\s\S]*\(nothing\)/);
  const { data, proposal } = chat("propose");
  const asked = askRun(data, { ...at, proposal: proposal!.id }, now);
  const thread = ran(withThread(data, asked.thread), at, asked.job, { exit: 0, output: "clean", ms: 400 })!;
  assert.equal(unreadRun(thread, at.message)?.id, proposal!.id, "ran and not read yet");
  const read = { ...thread, messages: thread.messages.map((message) => message.id === at.message
    ? { ...message, proposal: { ...message.proposal!, run: { ...message.proposal!.run!, read: true as const } } } : message) };
  assert.equal(unreadRun(read, at.message), undefined, "read once");
  assert.equal(unreadRun({ ...thread, messages: [...thread.messages, { id: "r", role: "user", text: "…", reads: proposal!.id }] }, at.message), undefined,
    "nor when a message already hands it over");
  assert.equal(unreadRun(asked.thread, at.message), undefined, "nor before it ran");
});

test("the card offers Always allow only for one plain command the list doesn't already let run (D86)", async () => {
  const { onAllowList, chains } = await import("./running.ts");
  assert.ok(onAllowList("git  status --short", ["git status"]), "an entry and more words");
  assert.ok(!onAllowList("git statusx", ["git status"]), "not a longer word");
  assert.ok(!onAllowList("git status; rm x", ["git status"]), "never a chain");
  assert.ok(!onAllowList("pnpm test", []));
  assert.deepEqual(["pnpm test", "Get-Process | Stop-Process", "echo $(whoami)", "type a > b"].map(chains), [false, true, true, true]);
});

test("a routine's command asks for its job unapproved, and only while it still waits on the allow list (D86 slice 4)", async () => {
  const { tryRun } = await import("./running.ts");
  const { data, proposal } = chat("full");
  const ask = { ...at, proposal: proposal!.id, tried: true as const };
  assert.deepEqual(tryRun(data, ask), { agentId: "keeper", computer: office,
    job: { proposal: proposal!.id, command: "git status", folder: "C:\\dev\\app", approved: false } });
  const off = ran(data, at, { proposal: proposal!.id, command: "git status", approved: false }, { unlisted: true })!;
  assert.throws(() => tryRun(withThread(data, off), ask), /doesn't wait on an allow list/, "off the list it waits for Run");
  assert.throws(() => tryRun(chat("propose").data, { ...ask, proposal: chat("propose").proposal!.id }), /doesn't wait on an allow list|no longer/,
    "a propose-only agent's waits for Run");
  assert.throws(() => tryRun(data, { ...ask, proposal: "other" }), /no longer in the conversation/);
});

test("Run from a device that approves carries its signature to the computer (D86 slice 3)", () => {
  const { data, proposal } = chat("propose");
  const signed = { credential: "cred-0123456789abcdef", authenticator: "AAAA", client: "eyJ0", signature: "MEUC" };
  assert.deepEqual(askRun(data, { ...at, proposal: proposal!.id, signed }, now).job.signed, signed);
  assert.equal(askRun(data, { ...at, proposal: proposal!.id }, now).job.signed, undefined);
});

test("a device and its computer show one code for a key, and sign one text for an order (D86 slice 3)", async () => {
  const { approvalCode, approvalText } = await import("./running.ts");
  // The same vectors as approve.rs's tests: the page and the app must agree byte for byte.
  assert.equal(await approvalCode("MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE"), "6662 3851");
  assert.equal(approvalText("c1", { proposal: "p1", command: "hostname" }), "atlaswork run\nc1\np1\n\nhostname");
  assert.equal(approvalText("c1", { proposal: "p1", command: "pnpm test", folder: "C:\\dev" }), "atlaswork run\nc1\np1\nC:\\dev\npnpm test");
});
