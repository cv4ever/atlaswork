// What an agent shows in a reply beyond words (agents-design D64), under its message in AgentPanel: answers you tap,
// and your own widgets and tasks drawn live from your records, so you log a value, tick a habit or finish a task
// without leaving the chat. The agent only points at them (`Display`); every change here is yours, saved as on the page.
// Styles: `.message-choices`, `.choice-*` and `.message-shown` in agents.css.
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { ArrowUp, CalendarDays, Check, PenLine, X } from "lucide-react";
import { useApp, useView } from "./appContext.ts";
import { usePortraitSrc } from "./crewStyle.ts";
import { daysBetween, formatDate } from "./dates.ts";
import type { Agent, Display } from "./model.ts";
import type { Block } from "./blocks.ts";
import { TaskRows } from "./pageGrid/TaskRows.tsx";
import { parseHome, placeName, tabKey } from "./place.ts";
import { Tip } from "./Popups.tsx";
import { DataBlock } from "./Widgets.tsx";
import * as workspace from "./workspace.ts";

/** How the answers draw (D89): cards when they weigh a trade-off, calendar leaves when each is a day, pills otherwise. */
function formOf(display: Display) {
  const choices = display.choices ?? [];
  const about = display.about ?? {};
  if (choices.some((choice) => about[choice]?.why || about[choice]?.wrongIf)) return "cards";
  return choices.length && choices.every((choice) => about[choice]?.day) ? "days" : "pills";
}

/** A card leans a few degrees toward the mouse, as the onboarding cards do; touch and pen leave it flat. */
function lean(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--lean-x", `${(0.5 - (event.clientY - box.top) / box.height) * 6}deg`);
  event.currentTarget.style.setProperty("--lean-y", `${((event.clientX - box.left) / box.width - 0.5) * 6}deg`);
}
function unlean(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--lean-x");
  event.currentTarget.style.removeProperty("--lean-y");
}

/** A day as a tear-off calendar leaf: the month on its band, the date large, the weekday and the answer's words under it. */
function Leaf({ day, words, today }: { day: string; words: string; today: string }) {
  const date = new Date(`${day}T12:00:00`);
  const away = daysBetween(today, day);
  return (
    <>
      <span className="choice-leaf-month">{formatDate(date, { month: "short" })}</span>
      <span className="choice-leaf-date">{date.getDate()}</span>
      <span className="choice-leaf-weekday">{formatDate(date, { weekday: "short" })}</span>
      <span className="choice-leaf-words">{words}</span>
      <span className="sr-only">{away === 0 ? ", today" : away === 1 ? ", tomorrow" : away > 1 ? `, in ${away} days` : ""}</span>
    </>
  );
}

/** Your own answer when none of the offered ones fits (D89): a line that sends as your message; Escape puts the choices back. */
function OwnAnswer({ agent, onSend, onCancel }: { agent?: Agent; onSend: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form className="choice-own" onSubmit={(event) => { event.preventDefault(); if (text.trim()) onSend(text.trim()); }}>
      <input ref={field} value={text} onChange={(event) => setText(event.target.value)} aria-label="Your own answer"
        placeholder={`Tell ${agent?.name ?? "them"} what you have in mind`} onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }} />
      <Tip label="Cancel"><button type="button" className="icon-button" aria-label="Cancel" onClick={onCancel}><X size={14} /></button></Tip>
      <Tip label="Send"><button type="submit" className="send-button" aria-label="Send" disabled={!text.trim()}><ArrowUp size={16} /></button></Tip>
    </form>
  );
}

/**
 * The answers an agent offered (`open` while nothing was picked and nobody wrote since), as cards, calendar leaves or
 * pills (`formOf`), with the agent's own pick wearing its face and Something else always last (D89). Once answered only
 * the picked one stays: a card stamped with a seal, a leaf torn off, a pill ticked; an answer typed instead folds them.
 */
export function ChoiceChips({ display, open, agent, today, onPick, onOwn }: {
  display: Display;
  open: boolean;
  /** Who offered them, whose face marks their pick. */
  agent?: Agent;
  today: string;
  onPick?: (option: string) => void;
  /** Sends an answer you wrote yourself; absent while the chat is read-only. */
  onOwn?: (text: string) => void;
}) {
  const portraitSrc = usePortraitSrc();
  const [writing, setWriting] = useState(false);
  // The seal and the tear play when you pick here, never for an answer already picked when the chat drew.
  const [pickedAtStart] = useState(display.picked);
  const choices = display.choices ?? [];
  const live = open && !!onPick && !display.picked;
  if (!display.picked && !live) return null;
  const form = formOf(display);
  const about = display.about ?? {};
  const fresh = display.picked !== pickedAtStart || undefined;
  const theirs = (choice: string) => choice === display.recommended && agent;
  const own = onOwn && writing && <OwnAnswer agent={agent} onSend={onOwn} onCancel={() => setWriting(false)} />;
  const card = (choice: string) => (
    <>
      {theirs(choice) && <span className="choice-sticker"><img src={portraitSrc(agent!)} alt="" />{agent!.name}'s pick</span>}
      <strong>{choice}</strong>
      {about[choice]?.why && <span className="choice-why">{about[choice].why}</span>}
      {about[choice]?.wrongIf && <span className="choice-wrong"><b>Wrong if</b> {about[choice].wrongIf}</span>}
    </>
  );

  if (display.picked) {
    const picked = display.picked;
    const others = choices.filter((choice) => choice !== picked);
    if (form === "cards") return (
      <div className="message-choices choice-cards" role="group" aria-label="Your answer">
        <div className="choice-card is-picked" data-fresh={fresh}><span className="choice-seal" aria-label="Chosen"><Check size={18} /></span>{card(picked)}</div>
        {others.length > 0 && <p className="choice-aside">Set aside: {others.join(", ")}</p>}
      </div>
    );
    if (form === "days") return (
      <div className="message-choices choice-days" role="group" aria-label="Your answer">
        <span className="choice-leaf is-picked" data-fresh={fresh}><Leaf day={about[picked]!.day!} words={picked} today={today} /></span>
      </div>
    );
    return <div className="message-choices" role="group" aria-label="Your answer"><span className="message-choice is-picked"><Check size={14} aria-hidden="true" />{picked}</span></div>;
  }

  if (form === "cards") return (
    <div className="message-choices choice-cards" role="group" aria-label="Answers you can tap">
      {choices.map((choice) => <button key={choice} type="button" className="choice-card" onPointerMove={lean} onPointerLeave={unlean}
        onClick={() => onPick!(choice)}>{card(choice)}</button>)}
      {onOwn && (own || <button type="button" className="choice-card choice-else" onPointerMove={lean} onPointerLeave={unlean} onClick={() => setWriting(true)}>
        <strong><PenLine size={16} aria-hidden="true" />Something else</strong><span className="choice-why">Neither fits? Say what you have in mind.</span></button>)}
    </div>
  );
  if (form === "days") return (
    <div className="message-choices choice-days" role="group" aria-label="Days you can tap">
      {choices.map((choice) => <button key={choice} type="button" className="choice-leaf" onClick={() => onPick!(choice)}>
        {theirs(choice) && <img className="choice-face" src={portraitSrc(agent!)} alt={`${agent!.name}'s pick`} />}
        <Leaf day={about[choice]!.day!} words={choice} today={today} /></button>)}
      {onOwn && !writing && <button type="button" className="choice-leaf choice-else" onClick={() => setWriting(true)}><CalendarDays size={18} aria-hidden="true" />Another day</button>}
      {own}
    </div>
  );
  return (
    <div className="message-choices" role="group" aria-label="Answers you can tap">
      {choices.map((choice) => (
        <Tip key={choice} label={theirs(choice) ? `${agent!.name}'s pick` : undefined}>
          <button type="button" className="message-choice" onClick={() => onPick!(choice)}>
            {theirs(choice) && <img className="choice-face" src={portraitSrc(agent!)} alt="" />}{choice}</button>
        </Tip>
      ))}
      {onOwn && !writing && <button type="button" className="message-choice choice-else" onClick={() => setWriting(true)}><PenLine size={14} aria-hidden="true" />Something else</button>}
      {own}
    </div>
  );
}

/** The widgets and tasks a reply points at, as they are now: what's gone since says so in one quiet line. */
export function ShownItems({ display, readOnly }: { display: Display; readOnly: boolean }) {
  const { actions } = useApp();
  const data = useView((view) => view.data);
  const today = useView((view) => view.today);
  const blocks = (display.blocks ?? [])
    .map(({ place, id }) => ({ place, block: workspace.pageOf(data, place)?.find((item) => item.id === id && !item.removed) }));
  const tasks = (display.taskIds ?? []).flatMap((id) => data.tasks.find((task) => task.id === id) ?? []);
  const gone = blocks.filter((item) => !item.block).length + (display.taskIds?.length ?? 0) - tasks.length;
  const save = (place: string) => (next: Block) => { actions.apply((d) => workspace.editBlock(d, place, next)); };
  // A domain page's Home key is its tab; a project's Home is its bare id, its tab `project:<id>`.
  const open = (place: string) => {
    const home = parseHome(place);
    if (home.kind !== "topic") actions.openTab(tabKey(home));
  };
  return (
    <div className="message-shown" inert={readOnly || undefined}>
      {blocks.map(({ place, block }) => block && (
        <figure key={`${place}/${block.id}`}>
          <DataBlock block={block} today={today} notes={data.notes} onChange={save(place)}
            onOpenNote={(note) => actions.openResource(note, false, [note.id])} onEditNote={(id, body) => actions.changeNote(id, { body })} />
          <figcaption><button type="button" className="text-button" onClick={() => open(place)}>On {placeName(data, place)}</button></figcaption>
        </figure>
      ))}
      {tasks.length > 0 && <div className="message-tasks"><TaskRows tasks={tasks} showDomain /></div>}
      {gone > 0 && <p className="message-gone">{gone === 1 ? "One thing shown here is gone from its page." : `${gone} things shown here are gone from their pages.`}</p>}
    </div>
  );
}
