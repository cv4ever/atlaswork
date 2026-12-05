// The phone's Today (agents-design D87, Carlos's pick O2 of 2026-12-05): the crew first. Under a one-line head, the day
// as a ribbon (the sun at now, buds for timed tasks, rings for timed steps), the crew's faces (a
// ring and a count on whoever waits on you, a dot for news; a tap opens their chat), one card at a time for what they
// bring today (a next step for your yes, a question a routine left, ideas, a brief), each a speech bubble whose tail
// points at its speaker's face, the next three things to do, and a field that asks Atlas. The whole day (day line,
// tray, parts, Coming up, widgets) is one tap away. Larger screens never show any of it (today.css).
import { useRef, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { ArrowUp, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, MessageCircle, Mic, X } from "lucide-react";
import { needsYou } from "../agents.ts";
import { useApp, useUi, useView } from "../appContext.ts";
import { usePortraitSrc } from "../crewStyle.ts";
import { isClock } from "../dates.ts";
import { canDictate, useDictation } from "../dictation.ts";
import type { Agent } from "../model.ts";
import { atlasId } from "../model.ts";
import { TaskRows } from "../pageGrid/TaskRows.tsx";
import { Tip } from "../Popups.tsx";
import { useHold } from "../shell/PhoneNav.tsx";
import type { RosterEntry } from "../view.ts";
import { skyAt } from "../sky.ts";
import { atlasLineOf, clockOf, dayParts, lineShare, minuteNow, minuteOf, nextUpOf, placedAt, ribbonLanes } from "./day.ts";
import { MoonFace, SunFace } from "./TodayHead.tsx";
import { useDaySteps } from "./steps.ts";
import { FirstMorningRow } from "./Notices.tsx";
import { OtherTime } from "./TodayCrew.tsx";
import { SpeechTail } from "./SpeechTail.tsx";

/** One thing the crew brings today, as the deck shows it: who says it, where, what and the one action that answers it;
 *  or a card that draws itself (`custom`: the first morning's guide, which brings its own tail). */
type Card = { key: string; label: string; custom: ReactElement } | {
  key: string; custom?: undefined; agent: Agent; label: string; title: string; why?: string; when?: string;
  main: ReactNode; more?: ReactNode; skip?: () => void; talk: string; talkLabel: string;
};

/** A sideways swipe of 56px or more moves the deck, as a domain's heading moves between domains (D59). */
const swipeDistance = 56;
/** Marks on the day ribbon closer than this many minutes would touch at a phone's width (14px of about 330px for 16 hours). */
const laneGap = 45;

/** One face in the crew row: a tap opens its chat; holding it points Today's Ask field at that agent (Carlos's A3). */
function CrewFace({ entry, aimed }: { entry: RosterEntry; aimed: boolean }) {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const hold = useHold(() => {
    actions.setUi({ askTo: entry.agent.id });
    document.querySelector<HTMLInputElement>(".phone-ask input")?.focus();
  }, () => actions.chatWith(entry.thread), true);
  const waiting = needsYou(entry.presence) ? entry.presence.kind === "approval" ? entry.presence.count : 1 : 0;
  const label = waiting ? `${entry.agent.name}, ${waiting} waiting on you` : entry.unread ? `${entry.agent.name}, ${entry.unread} unread` : entry.agent.name;
  return (
    <li>
      <Tip label={`${label}. Hold to ask ${entry.agent.name}`}>
        <button className="phone-crew-face" data-agent={entry.agent.id} data-wait={waiting > 0 || undefined} data-news={!waiting && entry.unread > 0 || undefined}
          data-aimed={aimed || undefined} aria-label={label} {...hold}>
          <img src={portraitSrc(entry.agent)} alt="" />
          <span aria-hidden="true">{entry.agent.name}</span>
          {waiting > 0 && <b className="phone-crew-count" aria-hidden="true">{waiting}</b>}
        </button>
      </Tip>
    </li>
  );
}

/** The crew as faces, whoever waits on you first, then whoever has news. */
function CrewFaces() {
  const roster = useView((view) => view.chat.roster);
  const askTo = useUi((ui) => ui.askTo);
  const rank = (entry: RosterEntry) => needsYou(entry.presence) ? 2 : entry.unread ? 1 : 0;
  return (
    <ul className="phone-crew" aria-label="Your crew">
      {[...roster].sort((a, b) => rank(b) - rank(a)).map((entry) => <CrewFace key={entry.agent.id} entry={entry} aimed={askTo === entry.agent.id} />)}
    </ul>
  );
}

/**
 * The day as a slim ribbon from 07:00 to 23:00 under the head (Carlos's U3 of 2026-12-05): the sun or tonight's moon at
 * now, the hours gone pale, each timed task a bud in its domain's colour (a flower once ticked) that opens it, and each
 * timed next step a dashed ring that brings its card to the front of the deck. The whole day keeps the full day line.
 */
function DayRibbon({ onStep }: { onStep: (key: string) => void }) {
  const { actions } = useApp();
  const now = useView((view) => view.now);
  const daypart = useView((view) => view.daypart);
  const today = useView((view) => view.today);
  const shown = useView((view) => view.todayDay);
  const domains = useView((view) => view.domains);
  const steps = useDaySteps();
  const minute = minuteNow(now);
  const share = lineShare(minute);
  const sky = skyAt(new Date(now), daypart);
  const timed = dayParts.flatMap((part) => shown.parts[part.part])
    .flatMap((task) => { const at = minuteOf(placedAt(task, today)); return at === null ? [] : [{ at, task }]; });
  // Buds and rings in time order, each in a lane, so marks that would touch stack instead of overlapping.
  const marks = [...timed, ...steps.flatMap((step) => step.minute === undefined ? [] : [{ at: step.minute, step }])].sort((a, b) => a.at - b.at);
  const lanes = ribbonLanes(marks.map((mark) => mark.at), laneGap);
  // The sun rides an arc over the ribbon, highest at its middle (px from the top).
  const sunTop = 26 - 18 * 4 * share * (1 - share);
  return (
    <div className="phone-sky" aria-label="Your day" style={{ "--now": share } as CSSProperties}>
      <svg className="phone-sky-land" viewBox="0 0 1000 56" preserveAspectRatio="none" aria-hidden="true">
        <path className="day-line-arc" d="M12 28 Q500 -8 988 28" />
        <path className="day-line-hill" d="M0 38 C160 30 300 36 460 34 S800 28 1000 36 V56 H0Z" />
      </svg>
      <span className="phone-sky-past" aria-hidden="true" />
      <svg className="phone-sky-sun" viewBox={sky.state === "night" ? "-7.5 -7.5 15 15" : "-13 -13 26 26"} aria-hidden="true"
        style={{ "--at": share, top: sunTop } as CSSProperties}>
        {sky.state === "night" ? <MoonFace phase={sky.phase} south={sky.south} /> : <SunFace />}
      </svg>
      {marks.map((mark, index) => "task" in mark ? (
        <Tip key={mark.task.id} label={`${clockOf(mark.at)} ${mark.task.title}`}>
          <button className="phone-sky-bud" data-done={mark.task.done || undefined} aria-label={`${clockOf(mark.at)}: ${mark.task.title}${mark.task.done ? ", done" : ""}`}
            style={{ "--at": lineShare(mark.at), "--lane": lanes[index], "--hue": domains.find((domain) => domain.name === mark.task.domain)?.hue || "var(--accent)" } as CSSProperties}
            onClick={() => actions.editTask(mark.task)} />
        </Tip>
      ) : (
        <Tip key={mark.step.key} label={`${clockOf(mark.at)} ${mark.step.title}? ${mark.step.agent.name} asks`}>
          <button className="phone-sky-step" aria-label={`${mark.step.agent.name} suggests ${mark.step.title} at ${clockOf(mark.at)}`}
            style={{ "--at": lineShare(mark.at), "--lane": lanes[index] } as CSSProperties} onClick={() => onStep(`step-${mark.step.key}`)} />
        </Tip>
      ))}
      <p className="phone-sky-hours" aria-hidden="true">
        {[7, 11, 15, 19, 23].filter((hour) => Math.abs(lineShare(hour * 60) - share) > 0.14).map((hour) => (
          <span key={hour} style={{ "--at": lineShare(hour * 60) } as CSSProperties}>{String(hour).padStart(2, "0")}</span>
        ))}
        <span className="phone-sky-now" style={{ "--at": share } as CSSProperties}>Now {clockOf(minute)}</span>
      </p>
    </div>
  );
}

/** What waits on you, one card at a time: answer it, put it off, talk it over, or swipe to the next. `jump` brings a
 *  card to the front (a step's ring on the ribbon), once per request. */
function CrewDeck({ jump }: { jump: { key: string; n: number } | null }) {
  const { actions } = useApp();
  const steps = useDaySteps();
  const asks = useView((view) => view.todayAsks);
  const ideas = useView((view) => view.todayIdeas);
  const briefs = useView((view) => view.todayBriefs);
  const open = useView((view) => view.todayTasks.open);
  const focus = useView((view) => view.todayFocus);
  const today = useView((view) => view.today);
  const now = useView((view) => view.now);
  const guide = useView((view) => view.firstMorning === "pending");
  const [index, setIndex] = useState(0);
  // The next card rises in only once you've moved the deck, never on load (DESIGN.md, motion).
  const [moved, setMoved] = useState(false);
  const start = useRef<number | null>(null);
  const [jumped, setJumped] = useState(0);
  // The most cards this visit showed at once, and since when: answering them all earns one moment (Carlos's W2).
  const [peak, setPeak] = useState({ cards: 0, since: 0 });
  const shown = useView((view) => view.todayDay);
  const news = briefs.filter((entries) => !steps.some((step) => step.agent.id === entries[0].brief.agent.id));
  const cards: Card[] = [
    // The first morning's question leads until it's answered or put off (agents-design D35, D87).
    ...guide ? [{ key: "first-morning", label: "Getting started", custom: <FirstMorningRow card /> }] : [],
    ...steps.map((step): Card => ({
      key: `step-${step.key}`, agent: step.agent, label: step.label, title: step.title, why: step.why,
      when: step.minute === undefined ? "Today" : clockOf(step.minute),
      main: <button className="primary-button" onClick={() => actions.applySteps([step])}><Check size={16} />Apply</button>,
      more: <OtherTime step={step} />, skip: () => actions.skipStep(step.key),
      talk: step.proposal?.thread ?? `agent:${step.agent.id}`, talkLabel: step.proposal ? "See it" : "Talk it over",
    })),
    ...asks.slice(0, 1).map(({ thread, from, to }): Card => ({
      key: "asks", agent: from, label: asks.length === 1 ? "A question waits" : `${asks.length} questions wait`,
      title: `${from.name} wants to ask ${to.name}`, why: "Nothing goes to them until you say so.",
      main: <button className="primary-button" onClick={() => actions.openConversation(thread)}>See the question</button>, talk: thread, talkLabel: "Talk it over",
    })),
    ...ideas.slice(0, 1).map(({ thread, agent, first, count }): Card => ({
      key: "ideas", agent, label: ideas.length === 1 ? "Ideas for next week" : `${ideas.length} agents have ideas`,
      title: first || `${count} suggestions`,
      main: <button className="primary-button" onClick={() => actions.chatWith(thread)}>See the ideas</button>, talk: thread, talkLabel: "Talk it over",
    })),
    ...news.map((entries): Card => {
      const { brief } = entries[0];
      return {
        key: `brief-${brief.agent.id}`, agent: brief.agent, label: entries[0].label, title: brief.title, why: brief.line,
        main: <button className="primary-button" onClick={() => actions.actOnBrief(brief.action)}>{brief.action.label}</button>,
        skip: () => actions.setBriefState(entries[0].place, { dismissed: brief.key }),
        talk: `agent:${brief.agent.id}`, talkLabel: "Talk it over",
      };
    }),
  ];
  if (cards.length > peak.cards) setPeak({ cards: cards.length, since: peak.cards ? peak.since : now });
  if (jump && jump.n !== jumped) {
    setJumped(jump.n);
    const found = cards.findIndex((card) => card.key === jump.key);
    if (found >= 0) { setIndex(found); setMoved(true); }
  }
  if (!cards.length && peak.cards) {
    // Everything answered: one moment, seeds falling once around Atlas's bubble, then what's next.
    const minutes = Math.round((now - peak.since) / 60_000);
    const nowMinute = minuteNow(now);
    const next = dayParts.flatMap((part) => shown.parts[part.part])
      .map((task) => ({ task, at: minuteOf(placedAt(task, today)) })).find(({ task, at }) => !task.done && at !== null && at >= nowMinute);
    return (
      <section className="phone-card phone-done" aria-label="All answered">
        <SpeechTail agentId={atlasId} />
        <span className="phone-done-seeds" aria-hidden="true">{Array.from({ length: 7 }, (_, seed) => <i key={seed} style={{ "--seed": seed } as CSSProperties} />)}</span>
        <h2>That's everything. Nicely done.</h2>
        <p>{peak.cards} {peak.cards === 1 ? "answer" : "answers"} {minutes < 1 ? "in under a minute" : `in ${minutes} minute${minutes === 1 ? "" : "s"}`}.
          {next && <> Next: <button className="text-button" onClick={() => actions.editTask(next.task)}>{next.task.title}</button> at {clockOf(next.at!)}.</>}</p>
      </section>
    );
  }
  if (!cards.length) {
    const line = atlasLineOf(open, focus, steps, today, minuteNow(now));
    // Nothing waits: Atlas's line on what matters most, a bubble from his face like every card.
    return (
      <p className="phone-card phone-calm">
        <SpeechTail agentId={atlasId} />
        {line.lead ? <><button className="text-button" onClick={() => actions.editTask(line.lead!)}>{line.lead.title}</button>{line.after}</> : <>{line.before}{line.after}</>}
      </p>
    );
  }
  const at = Math.min(index, cards.length - 1);
  const card = cards[at];
  const move = (by: number) => { setIndex((at + by + cards.length) % cards.length); setMoved(true); };
  return (
    <section className="phone-deck" aria-roledescription="carousel" aria-label="Waiting on you" data-moved={moved || undefined}>
      <div className="phone-deck-pile" data-stack={cards.length > 1 || undefined}>
        <article key={card.key} className="phone-card"
          aria-roledescription="slide" aria-label={`${at + 1} of ${cards.length}: ${card.custom ? card.label : `${card.agent.name}, ${card.title}`}`}
          onPointerDown={(event) => { start.current = event.clientX; }}
          onPointerUp={(event) => {
            const moved = start.current === null ? 0 : event.clientX - start.current;
            start.current = null;
            if (cards.length > 1 && Math.abs(moved) >= swipeDistance) move(moved < 0 ? 1 : -1);
          }}>
          {card.custom ? card.custom : <>
            <SpeechTail agentId={card.agent.id} />
            <div className="phone-card-body">
              <p className="phone-card-meta">{card.when && <><Clock size={12} aria-hidden="true" />{card.when}<span aria-hidden="true">·</span></>}{card.label}</p>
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

/** The next three things to do today, ticked here like any task row, under how many are left and how many are late,
 *  and the way into the whole day. */
function NextUp() {
  const { actions } = useApp();
  const shown = useView((view) => view.todayDay);
  const { open, done, lateCount: late } = useView((view) => view.todayTasks);
  const focus = useView((view) => view.todayFocus);
  const today = useView((view) => view.today);
  const now = useView((view) => view.now);
  const steps = useDaySteps();
  const next = nextUpOf(shown, focus, today, minuteNow(now), new Set(steps.flatMap((step) => step.task ? [step.task.id] : [])));
  return (
    <section className="phone-next" aria-label="Next">
      <div className="phone-next-head">
        <h2>Next</h2>
        <span>{open.length ? <>{open.length} to go{late > 0 && <> · <b>{late} late</b></>}</> : done.length ? `All ${done.length} done` : "A clear day"}</span>
      </div>
      {next.length > 0 && <TaskRows tasks={next} limit={3} showDomain among={open} timeOf={(task) => isClock(task.at) && task.due === today ? task.at : ""} />}
      <button className="secondary-button phone-whole-day" onClick={(event) => {
        actions.setUi({ phoneDay: true });
        event.currentTarget.closest(".today-page")?.scrollIntoView({ block: "start" });
      }}>
        <CalendarDays size={16} />The whole day{open.length > next.length ? `, ${open.length - next.length} more` : ""}</button>
    </section>
  );
}

export function PhoneToday() {
  const [jump, setJump] = useState<{ key: string; n: number } | null>(null);
  return (
    <div className="phone-today">
      <DayRibbon onStep={(key) => setJump({ key, n: (jump?.n ?? 0) + 1 })} />
      <CrewFaces />
      <CrewDeck jump={jump} />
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

/**
 * Ask from Today: the words go to Atlas, or to the agent whose face you held (a chip with × to go back to Atlas), and
 * that chat opens to show the reply. The microphone fills the field as you speak (Carlos's A2), where the browser
 * recognises speech. Stays at the foot while you scroll.
 */
export function PhoneAsk() {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const askTo = useUi((ui) => ui.askTo);
  const agents = useView((view) => view.data.agents);
  const [text, setText] = useState("");
  const spokenAfter = useRef("");
  const dictation = useDictation((heard) => setText(spokenAfter.current + heard));
  const listening = dictation.state === "listening";
  const atlas = agents.find((agent) => agent.id === atlasId);
  const aimed = askTo ? agents.find((agent) => agent.id === askTo) : undefined;
  const to = aimed ?? atlas;
  const name = to?.name ?? "Atlas";
  const trouble = dictation.state === "blocked" ? "The microphone is blocked. Allow it for this site in the browser's settings."
    : dictation.state === "failed" ? "The browser's speech service didn't answer. Try again, or type it." : "";
  return (
    <form className="phone-ask" data-listening={listening || undefined} onSubmit={(event) => {
      event.preventDefault();
      dictation.stop();
      actions.askAgent(to?.id ?? atlasId, text);
      setText("");
    }}>
      {aimed ? (
        <Tip label={`Ask ${atlas?.name ?? "Atlas"} instead`}><button type="button" className="phone-ask-to" aria-label={`Asking ${aimed.name}. Ask ${atlas?.name ?? "Atlas"} instead`}
          onClick={() => actions.setUi({ askTo: null })}><img src={portraitSrc(aimed)} alt="" />{aimed.name}<X size={12} aria-hidden="true" /></button></Tip>
      ) : atlas && <img src={portraitSrc(atlas)} alt="" />}
      <input value={text} onChange={(event) => { dictation.stop(); setText(event.target.value); }} enterKeyHint="send" aria-label={`Ask ${name}`}
        placeholder={listening ? "Listening…" : aimed ? `Ask ${name}` : "Ask, or hold a face"} />
      {canDictate && (
        <Tip label={listening ? "Stop listening" : "Speak"}><button type="button" className="icon-button phone-ask-mic" aria-pressed={listening}
          aria-label={listening ? "Stop listening" : "Speak"} onClick={() => {
            if (listening) return dictation.stop();
            spokenAfter.current = text.trim() ? `${text.trimEnd()} ` : "";
            dictation.start();
          }}><Mic size={18} /></button></Tip>
      )}
      <Tip label="Send"><button type="submit" className="icon-button phone-ask-send" aria-label="Send" disabled={!text.trim()}><ArrowUp size={18} /></button></Tip>
      {trouble && <p className="phone-ask-trouble" role="alert">{trouble}</p>}
    </form>
  );
}
