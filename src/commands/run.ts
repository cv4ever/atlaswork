// run_command (agents-design D86): a proposal to run one PowerShell command on one of the account's computers with
// commands on, in a folder there, with why. The browser offers it to an agent with Run commands in a reply that lands
// in a chat; the agent function keeps it only while one of the account's computers has commands on and names those
// as its choices (`withRuns` in supabase/functions/agent/shell.ts), and lands it bound to the computer it names
// (`runs`, read from the account as it lands); without one, nothing.
import { runLimits } from "../../supabase/functions/agent/shell.ts";
import { pending, textOf } from "./define.ts";
import type { CommandDef } from "./define.ts";
import { lower } from "./request.ts";

export const run_command: CommandDef = {
  needs: ["run-commands"],
  // A chat reply the function lands, or a routine given the computers it may use (D86 slice 4).
  when: (request) => !!request.land || !!request.runs?.length,
  spec: () => ({
    description: "Propose running one PowerShell command on one of the person's computers, as them and without admin rights. It runs at once only if that computer's allow list has it; otherwise it waits for the person's Run. It runs after your reply; what it prints comes back to you in a later message.",
    progress: "Preparing a command",
    prompt: "When the person asks you to run, check, build, install or change something on one of their computers that a command does, call run_command once with one PowerShell command (no chains with ; or |, so the computer's allow list can match it), the folder it runs in when it matters, and why. Prefer commands that only read; never ask for passwords; say plainly what it will change. The command hasn't run when you answer: never say it ran, and never guess or invent its output. Once it ran, the app sends you what it printed in a message; answer from that.",
    args: {
      computer: { description: "Which of the person's computers runs it, by its name." },
      command: { description: "One PowerShell command, exactly as it should run.", max: runLimits.command },
      folder: { description: "The full path of the folder it runs in on that computer. Leave out for their home folder.", optional: true, max: runLimits.folder },
      why: { description: "What it does and why, in a few plain words the person reads beside it." },
    },
  }),
  propose: (request, args, id) => {
    const named = typeof args.computer === "string" ? lower(args.computer) : "";
    const computer = request.runs?.find((item) => lower(item.name) === named);
    const command = textOf(args.command, runLimits.command);
    const folder = textOf(args.folder, runLimits.folder);
    const why = textOf(args.why, runLimits.why);
    // A command half understood never lands: one line, or nothing.
    if (!computer || !command || /[\r\n]/.test(command) || !why) return undefined;
    return { ...pending(id), projectId: "", items: [], run: { computer: { id: computer.id, name: computer.name }, command, ...folder && { folder }, why } };
  },
};
