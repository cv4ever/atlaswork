// Where an agent works (agents-design D86 slice 2): the end of the message box's model line, "· on Thanos". It opens
// the account's computers, each with whether it's on and what it lets agents do, beside Any computer (where the files
// are, else the first that's on) and No computer (the workspace only). A pick is for this chat, as the model's is
// (D82); "Make it … usual" saves it as the agent's own. Shows only once the account has a computer.
import { Fragment, useEffect, useId, useState } from "react";
import { Check, ChevronDown, Monitor } from "lucide-react";
import { chatModelOf, inChat } from "../chatModel.ts";
import type { ChatModel } from "../chatModel.ts";
import { listComputers } from "../computers.ts";
import type { Computer } from "../computers.ts";
import type { Agent, Thread } from "../model.ts";
import { editedAgo } from "../StatusBar.tsx";

/** A computer seen this recently is on: its helper asks for work every 3 to 10 s (D84). */
const onMs = 60_000;

/** What a computer lets agents do, in words. */
const allows = (computer: Computer) => [computer.commands && "commands", computer.search && "search", computer.tidy && "tidying"].filter(Boolean).join(", ")
  || "linked folders only";

export function WorksOnChoice({ agent, thread, disabled, onChoose, onKeep }: {
  agent: Agent;
  thread: Thread;
  disabled?: boolean;
  onChoose: (choice: ChatModel) => void;
  /** Makes this chat's choice the agent's own. */
  onKeep: () => void;
}) {
  const popover = useId();
  const [computers, setComputers] = useState<Computer[]>([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let live = true;
    listComputers().then((list) => { if (live) setComputers(list); }, () => undefined);
    return () => { live = false; };
  }, []);
  if (!computers.length) return null;
  const on = inChat(agent, thread).worksOn;
  const chosen = chatModelOf(thread, agent.id)?.on !== undefined;
  const current = computers.find((computer) => computer.id === on);
  const label = on === "none" ? "no computer" : current?.name ?? "any computer";
  const who = agent.name;
  const pick = (value: string | null) => {
    onChoose({ on: value });
    document.getElementById(popover)?.hidePopover();
  };
  const row = (value: string | null, name: string, hint: string, dot?: boolean) => (
    <button type="button" role="option" aria-selected={(on ?? null) === value} className="model-row" onClick={() => pick(value)}>
      {dot === undefined ? <Monitor size={14} aria-hidden="true" /> : <span className="works-on-dot" data-on={dot || undefined} aria-hidden="true" />}
      <span className="model-row-name"><b>{name}</b><small>{hint}</small></span>
      {(on ?? null) === value && <Check size={14} aria-hidden="true" />}
    </button>
  );
  return <>
    <span className="model-line-sep" aria-hidden="true">·</span>
    <button type="button" popoverTarget={popover} disabled={disabled} className="model-line-model" data-chosen={chosen || undefined}
      aria-label={`${who} works on ${label}${chosen ? ", chosen for this chat" : ""}. Change for this chat`} onClick={() => setNow(Date.now())}>
      <Monitor size={12} aria-hidden="true" /><span>{on === "none" ? "No computer" : current?.name ?? "Any computer"}</span><ChevronDown size={12} aria-hidden="true" />
    </button>
    <div id={popover} popover="auto" className="model-picker works-on-picker" aria-label={`Where ${who} works in this chat`}>
      <div className="model-rows" role="listbox" aria-label="Computers">
        <p className="model-group">Works on</p>
        {row(null, "Any computer", "Where the files are, else the first that's on")}
        {computers.map((computer) => {
          const seen = computer.lastSeen ? Date.parse(computer.lastSeen) : 0;
          return <Fragment key={computer.id}>{row(computer.id, computer.name,
            `${seen ? `Seen ${editedAgo(computer.lastSeen!, now)}` : "Not seen yet"} · ${allows(computer)}`, now - seen < onMs)}</Fragment>;
        })}
        {row("none", "No computer", "Only your workspace")}
      </div>
      <p className="model-picker-foot">
        {chosen ? <>
          <span>Only this chat</span>
          <button type="button" className="text-button" onClick={() => pick(agent.worksOn ?? null)}>Use {who}'s usual</button>
          <button type="button" className="text-button" onClick={onKeep}>Make it {who}'s usual</button>
        </> : <span>A change here is for this chat only.</span>}
      </p>
    </div>
  </>;
}
