// The phone's Today (agents-design D86, Carlos's pick O2 of 2026-12-05): the crew first. Their faces across the top (a
// ring and a count on whoever waits on you, a dot for news; a tap opens their chat), one card at a time for what they
// bring today (a next step for your yes, a question a routine left, ideas, a brief), the next three things to do, and a
// field that asks Atlas. The whole day (day line, tray, parts, Coming up, widgets) is one tap away. Larger screens
// never show any of it (today.css).
import { useRef, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { ArrowUp, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, MessageCircle } from "lucide-react";
import { needsYou } from "../agents.ts";
import { useApp, useView } from "../appContext.ts";
import { usePortraitSrc } from "../crewStyle.ts";
import { isClock } from "../dates.ts";
import type { Agent } from "../model.ts";
import { atlasId } from "../model.ts";
import { TaskRows } from "../pageGrid/TaskRows.tsx";
import { Tip } from "../Popups.tsx";
import { atlasLineOf, clockOf, minuteNow, nextUpOf } from "./day.ts";
import { useDaySteps } from "./steps.ts";
import { FirstMorningRow } from "./Notices.tsx";
import { OtherTime } from "./TodayCrew.tsx";

/** One thing the crew brings today, as the deck shows it: who, where, what and the one action that answers it; or a
 *  card that draws itself (`custom`: the first morning's guide). */
type Card = { key: string; label: string; custom: ReactElement } | {
  key: string; custom?: undefined; agent: Agent; hue?: string; label: string; title: string; why?: string; when?: string;
  main: ReactNode; more?: ReactNode; skip?: () => void; talk: string; talkLabel: string;
};

/** A sideways swipe of 56px or more moves the deck, as a domain's heading moves between domains (D59). */
const swipeDistance = 56;

/** The crew as faces, whoever waits on you first, then whoever has news; a tap opens that agent's chat. */
function CrewFaces() {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const roster = useView((view) => view.chat.roster);
  const rank = (entry: (typeof roster)[number]) => needsYou(entry.presence) ? 2 : entry.unread ? 1 : 0;
  return (
    <ul className="phone-crew" aria-label="Your crew">
      {[...roster].sort((a, b) => rank(b) - rank(a)).map((entry) => {
        const waiting = needsYou(entry.presence) ? entry.presence.kind === "approval" ? entry.presence.count : 1 : 0;
        const label = waiting ? `${entry.agent.name}, ${waiting} waiting on you` : entry.unread ? `${entry.agent.name}, ${entry.unread} unread` : entry.agent.name;
        return (
          <li key={entry.agent.id}>
            <button className="phone-crew-face" data-wait={waiting > 0 || undefined} data-news={!waiting && entry.unread > 0 || undefined}
              style={{ "--hue": entry.hue ?? "var(--accent)" } as CSSProperties} aria-label={label} onClick={() => actions.chatWith(entry.thread)}>
              <img src={portraitSrc(entry.agent)} alt="" />
              <span aria-hidden="true">{entry.agent.name}</span>
              {waiting > 0 && <b className="phone-crew-count" aria-hidden="true">{waiting}</b>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** What waits on you, one card at a time: answer it, put it off, talk it over, or swipe to the next. */
function CrewDeck() {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const steps = useDaySteps();
  const asks = useView((view) => view.todayAsks);
  const ideas = useView((view) => view.todayIdeas);
  const briefs = useView((view) => view.todayBriefs);
  const roster = useView((view) => view.chat.roster);
  const open = useView((view) => view.todayTasks.open);
  const focus = useView((view) => view.todayFocus);
  const today = useView((view) => view.today);
  const now = useView((view) => view.now);
  const atlas = useView((view) => view.data.agents.find((agent) => agent.id === atlasId));
  const guide = useView((view) => view.firstMorning === "pending");
  const [index, setIndex] = useState(0);
  // The next card rises in only once you've moved the deck, never on load (DESIGN.md, motion).
  const [moved, setMoved] = useState(false);
  const start = useRef<number | null>(null);
  const hueOf = (agent: Agent) => roster.find((entry) => entry.agent.id === agent.id)?.hue;
  const news = briefs.filter((entries) => !steps.some((step) => step.agent.id === entries[0].brief.agent.id));
  const cards: Card[] = [
    // The first morning's question leads until it's answered or put off (agents-design D35, D86).
    ...guide ? [{ key: "first-morning", label: "Getting started", custom: <FirstMorningRow card /> }] : [],
    ...steps.map((step): Card => ({
      key: `step-${step.key}`, agent: step.agent, hue: step.hue, label: step.label, title: step.title, why: step.why,
      when: step.minute === undefined ? "Today" : clockOf(step.minute),
      main: <button className="primary-button" onClick={() => actions.applySteps([step])}><Check size={16} />Apply</button>,
      more: <OtherTime step={step} />, skip: () => actions.skipStep(step.key),
      talk: step.proposal?.thread ?? `agent:${step.agent.id}`, talkLabel: step.proposal ? "See it" : "Talk it over",
    })),
    ...asks.slice(0, 1).map(({ thread, from, to }): Card => ({
      key: "asks", agent: from, hue: hueOf(from), label: asks.length === 1 ? "A question waits" : `${asks.length} questions wait`,
      title: `${from.name} wants to ask ${to.name}`, why: "Nothing goes to them until you say so.",
      main: <button className="primary-button" onClick={() => actions.openConversation(thread)}>See the question</button>, talk: thread, talkLabel: "Talk it over",
    })),
    ...ideas.slice(0, 1).map(({ thread, agent, first, count }): Card => ({
      key: "ideas", agent, hue: hueOf(agent), label: ideas.length === 1 ? "Ideas for next week" : `${ideas.length} agents have ideas`,
      title: first || `${count} suggestions`,
      main: <button className="primary-button" onClick={() => actions.chatWith(thread)}>See the ideas</button>, talk: thread, talkLabel: "Talk it over",
    })),
    ...news.map((entries): Card => {
      const { brief } = entries[0];
      return {
        key: `brief-${brief.agent.id}`, agent: brief.agent, hue: hueOf(brief.agent), label: entries[0].label, title: brief.title, why: brief.line,
        main: <button className="primary-button" onClick={() => actions.actOnBrief(brief.action)}>{brief.action.label}</button>,
        talk: `agent:${brief.agent.id}`, talkLabel: "Talk it over",
      };
    }),
  ];
  if (!cards.length) {
    const line = atlasLineOf(open, focus, steps, today, minuteNow(now));
    return (
      <p className="phone-calm">
        {atlas && <img src={portraitSrc(atlas)} alt="" />}
        <span>{line.lead ? <><button className="text-button" onClick={() => actions.editTask(line.lead!)}>{line.lead.title}</button>{line.after}</> : <>{line.before}{line.after}</>}</span>
      </p>
    );
  }
  const at = Math.min(index, cards.length - 1);
  const card = cards[at];
  const move = (by: number) => { setIndex((at + by + cards.length) % cards.length); setMoved(true); };
  return (
    <section className="phone-deck" aria-roledescription="carousel" aria-label="Waiting on you" data-moved={moved || undefined}>
      <div className="phone-deck-pile" data-stack={cards.length > 1 || undefined}>
        <article key={card.key} className="phone-card" style={{ "--hue": (!card.custom && card.hue) || "var(--accent)" } as CSSProperties}
          aria-roledescription="slide" aria-label={`${at + 1} of ${cards.length}: ${card.custom ? card.label : `${card.agent.name}, ${card.title}`}`}
          onPointerDown={(event) => { start.current = event.clientX; }}
          onPointerUp={(event) => {
            const moved = start.current === null ? 0 : event.clientX - start.current;
            start.current = null;
            if (cards.length > 1 && Math.abs(moved) >= swipeDistance) move(moved < 0 ? 1 : -1);
          }}>
          {card.custom ? card.custom : <>
            <header className="phone-card-band">
              <img src={portraitSrc(card.agent)} alt="" />
              <p><strong>{card.agent.name}</strong><span>{card.label}</span></p>
              {card.when && <span className="phone-card-when"><Clock size={12} aria-hidden="true" />{card.when}</span>}
            </header>
            <div className="phone-card-body">
              <h2>{card.title}</h2>
              {card.why && <p>{card.why}</p>}
              <div className="phone-card-actions">
                {card.main}
                {card.skip && <button className="secondary-button" onClick={card.skip}>Not now</button>}
              </div>
              <div className="phone-card-foot">
                <button className="quiet-button" onClick={() => actions.chatWith(card.talk)}><MessageCircle size={16} />{card.talkLabel}</button>
                {card.more}
              </div>
            </div>
          </>}
        </article>
      </div>
      {cards.length > 1 && (
        <div className="phone-deck-nav">
          <Tip label="Previous"><button className="icon-button" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft size={16} /></button></Tip>
          <span>{at + 1} of {cards.length}</span>
          <Tip label="Next"><button className="icon-button" aria-label="Next" onClick={() => move(1)}><ChevronRight size={16} /></button></Tip>
        </div>
      )}
    </section>
  );
}

/** The next three things to do today, ticked here like any task row, and the way into the whole day. */
function NextUp() {
  const { actions } = useApp();
  const shown = useView((view) => view.todayDay);
  const open = useView((view) => view.todayTasks.open);
  const focus = useView((view) => view.todayFocus);
  const today = useView((view) => view.today);
  const now = useView((view) => view.now);
  const steps = useDaySteps();
  const next = nextUpOf(shown, focus, today, minuteNow(now), new Set(steps.flatMap((step) => step.task ? [step.task.id] : [])));
  return (
    <section className="phone-next" aria-label="Next">
      <h2>Next</h2>
      {next.length ? <TaskRows tasks={next} limit={3} showDomain among={open} timeOf={(task) => isClock(task.at) && task.due === today ? task.at : ""} />
        : <p className="phone-next-empty">Nothing left to do today.</p>}
      <button className="secondary-button phone-whole-day" onClick={(event) => {
        actions.setUi({ phoneDay: true });
        event.currentTarget.closest(".today-page")?.scrollIntoView({ block: "start" });
      }}>
        <CalendarDays size={16} />The whole day{open.length > next.length ? `, ${open.length - next.length} more` : ""}</button>
    </section>
  );
}

export function PhoneToday() {
  return (
    <div className="phone-today">
      <CrewFaces />
      <CrewDeck />
      <NextUp />
    </div>
  );
}

/** Back from the whole day to the crew; shown only while the whole day is open on a phone. */
export function PhoneBack() {
  const { actions } = useApp();
  return (
    <button className="quiet-button phone-back" onClick={(event) => {
      actions.setUi({ phoneDay: false });
      event.currentTarget.closest(".today-page")?.scrollIntoView({ block: "start" });
    }}><ChevronLeft size={16} />Your crew</button>
  );
}

/** Ask Atlas from Today: the words go to his chat, which opens to show the reply. Stays at the foot while you scroll. */
export function PhoneAsk() {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const atlas = useView((view) => view.data.agents.find((agent) => agent.id === atlasId));
  const [text, setText] = useState("");
  const name = atlas?.name ?? "Atlas";
  return (
    <form className="phone-ask" onSubmit={(event) => { event.preventDefault(); actions.askAtlas(text); setText(""); }}>
      {atlas && <img src={portraitSrc(atlas)} alt="" />}
      <input value={text} onChange={(event) => setText(event.target.value)} placeholder={`Ask ${name}, or tap a face`} aria-label={`Ask ${name}`} enterKeyHint="send" />
      <Tip label="Send"><button type="submit" className="icon-button" aria-label="Send" disabled={!text.trim()}><ArrowUp size={18} /></button></Tip>
    </form>
  );
}
