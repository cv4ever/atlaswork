import assert from "node:assert/strict";
import { runAppOn, runCommand } from "./run.ts";
import type { Server } from "./job.ts";
import type { RunOutcome } from "../../src/running.ts";

/** The agent function, keeping only what the helper reports for a command. */
function server() {
  const reported: RunOutcome[] = [];
  const none = () => Promise.reject(new Error("a command job asks nothing else"));
  const stub: Server = { model: none, see: none, outside: none, progress: none, land: none, fail: none, search: none, move: none, tidied: none,
    ran: async (_job, outcome) => { reported.push(outcome); } };
  return { stub, reported };
}
// As the function stores it: the request's JSON text.
const request = (order: unknown) => JSON.parse(JSON.stringify(JSON.stringify(order)));

Deno.test("a command goes to the app as one line, and only its own job's answer is reported (D86)", async () => {
  const lines: string[] = [];
  const app = runAppOn((line) => lines.push(line));
  const { stub, reported } = server();
  const running = runCommand({ id: "j1", kind: "command", request: request({ proposal: "p1", command: "git status", folder: "C:\\dev", approved: false }) },
    stub, app.ask);
  await Promise.resolve();
  assert.deepEqual(lines.map((line) => JSON.parse(line)), [{ run: { job: "j1", proposal: "p1", command: "git status", folder: "C:\\dev", approved: false } }]);
  app.heard({ job: "other", exit: 0, output: "", ms: 5 });
  app.heard({ job: "j1", exit: 1, output: "fatal: not a git repository", ms: 120 });
  assert.equal(await running, "command ended with 1");
  assert.deepEqual(reported, [{ exit: 1, output: "fatal: not a git repository", ms: 120 }]);
});

Deno.test("a command off the list, one stopped at its limit, an app that never answers and an unreadable request are each reported (D86)", async () => {
  const lines: string[] = [];
  const app = runAppOn((line) => lines.push(line));
  const { stub, reported } = server();
  const order = request({ proposal: "p1", command: "Remove-Item x", approved: false });
  const unlisted = runCommand({ id: "j2", request: order }, stub, app.ask);
  await Promise.resolve();
  app.heard({ job: "j2", unlisted: true });
  assert.equal(await unlisted, "command not on the allow list");
  const stopped = runCommand({ id: "j3", request: order }, stub, app.ask);
  await Promise.resolve();
  app.heard({ job: "j3", exit: null, output: "still going", ms: 120_000, stopped: true });
  assert.equal(await stopped, "command stopped after 120 s");
  const quiet = runAppOn(() => {}, 10);
  assert.equal(await runCommand({ id: "j4", request: order }, stub, quiet.ask), "command failed");
  assert.equal(await runCommand({ id: "j5", request: JSON.stringify({ proposal: "p1", command: "", approved: true }) }, stub, quiet.ask), "command failed");
  assert.deepEqual(reported, [
    { unlisted: true },
    { exit: null, output: "still going", ms: 120_000, stopped: true },
    { failed: "The Atlaswork app on this computer didn't answer. Try again." },
    { failed: "Its request couldn't be read on this computer. Ask again." },
  ]);
});
