import assert from "node:assert/strict";
import { specsOf } from "../../../src/commands.ts";
import { atlasId } from "../../../src/model.ts";
import { normalize } from "../../../src/workspace.ts";
import { parseSnapshot } from "./logic.ts";
import type { Snapshot } from "./logic.ts";
import { systemPrompt } from "./prompt.ts";
import { runAskIn, runJobOf, runOutcomeOf, withRuns } from "./shell.ts";

const data = normalize(null).data;
const atlas = data.agents.find((agent) => agent.id === atlasId)!;
const land = { threadId: "agent:atlas", messageId: "m1" };
const runCommand = specsOf({ agent: atlas, data, land }).find((command) => command.name === "run_command")!;
const snapshot: Snapshot = {
  agent: { name: "Atlas", role: "Guide", instructions: "Be brief.", warmth: "Even", detail: "Brief" },
  tools: [], commands: [runCommand], places: ["Everyday"], notes: [], tasks: [], history: [], request: "What changed in my app?", today: "2026-12-05",
};

Deno.test("run_command is offered to a chat reply, crosses the boundary, and names only computers with commands on (D86)", () => {
  assert.ok(runCommand, "Atlas has every tool, so a chat reply of his is offered it");
  assert.ok(!specsOf({ agent: atlas, data }).some((command) => command.name === "run_command"), "nor a routine or anything else that lands nowhere");
  assert.ok(!specsOf({ agent: { ...atlas, id: "keeper", tools: {} }, data, land }).some((command) => command.name === "run_command"),
    "nor an agent with Run commands off, as it starts");
  const parsed = parseSnapshot(JSON.stringify({ ...snapshot, commands: [{ ...runCommand, args: { ...runCommand.args, computer: { ...runCommand.args.computer, oneOf: ["Not mine"] } } }] }))!;
  const offered = withRuns(parsed, ["Office PC", "Laptop"]);
  assert.deepEqual(offered.commands[0].args.computer.oneOf, ["Office PC", "Laptop"], "the function's names replace any a browser sent");
  assert.equal(offered.noRuns, undefined);
  const none = withRuns(parsed, []);
  assert.deepEqual([none.commands, none.noRuns], [[], true], "without a computer it goes, and the agent is told it can't");
  assert.match(systemPrompt(none), /can't run commands or programs/);
  assert.equal(parseSnapshot(JSON.stringify(none))?.noRuns, true, "a stored job keeps it");
  assert.doesNotMatch(systemPrompt(offered), /can't run commands/);
  const plain = { ...snapshot, commands: [] };
  assert.equal(withRuns(plain, []), plain, "an agent never offered it hears nothing about commands");
});

Deno.test("a Run, a command job and a computer's report are read only whole (D86)", () => {
  const at = { thread: "agent:atlas", message: "a1", proposal: "p1" };
  assert.deepEqual(runAskIn(JSON.stringify({ run: at })), at);
  assert.equal(runAskIn(JSON.stringify({ run: { ...at, proposal: "" } })), null);
  assert.equal(runAskIn(JSON.stringify({ tidy: at })), null);
  assert.deepEqual(runJobOf(JSON.stringify({ proposal: "p1", command: "git status", folder: "C:\\dev", approved: true })),
    { proposal: "p1", command: "git status", folder: "C:\\dev", approved: true });
  assert.equal(runJobOf(JSON.stringify({ proposal: "p1", command: "git status" })), null, "whether it was approved is never guessed");
  assert.equal(runJobOf(JSON.stringify({ proposal: "p1", command: "x".repeat(1001), approved: true })), null);
  assert.deepEqual(runOutcomeOf({ exit: 0, output: "clean", ms: 80 }), { exit: 0, output: "clean", ms: 80 });
  assert.deepEqual(runOutcomeOf({ exit: null, output: "", ms: 120_000, stopped: true }), { exit: null, output: "", ms: 120_000, stopped: true });
  assert.deepEqual(runOutcomeOf({ unlisted: true }), { unlisted: true });
  assert.deepEqual(runOutcomeOf({ failed: "Commands are off on this computer." }), { failed: "Commands are off on this computer." });
  assert.equal(runOutcomeOf({ exit: 0, output: "x".repeat(8001), ms: 5 }), null, "more output than a card keeps");
  assert.equal(runOutcomeOf({ exit: 1.5, output: "", ms: 5 }), null);
});
