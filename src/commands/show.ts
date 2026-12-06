// Commands that show something in the reply and change nothing (D64): answers to tap, the person's widgets and tasks.
import { calendarAccess, calendarLevels, canUse } from "../model.ts";
import type { CalendarLevel, Chart, ChoiceAbout, Diagram, Display } from "../model.ts";
import { homeKey } from "../place.ts";
import { isDay, texts, textOf, records } from "./define.ts";
import type { CommandDef } from "./define.ts";
import { widgetsHere, openTasks, openTitles, lower } from "./request.ts";
import type { Request } from "./request.ts";

// The chat always adds its own "Something else" (D89), so an answer that only says that would show twice.
const otherwise = /^(something else|anything else|other|none of (these|the above)|neither)[.!…]*$/i;

// Richer replies (agents-design D64): answers the person taps instead of typing, and their own widgets and tasks
// drawn live in the reply. Both only point; the person logs, ticks and answers.
export const offer_choices: CommandDef = {
  needs: [],
  // Answers to tap need the person there: never in a routine's run (nobody taps) or another agent's question (D50).
  // A weekly improvement's choices come from its numbered suggestions instead (`improveChoices`, D68).
  when: (request) => !request.routine && !request.asked,
  spec: () => ({
    shows: true,
    description: "Offer the person 2 to 5 answers to the question your reply ends with. Each shows as a button that sends it as their answer, and the chat adds a 'Something else' of its own.",
    progress: "Offering choices",
    prompt: "When you need the person to choose or to clarify before you can help (which option, how much, which day), end your reply with the question and call offer_choices with 2 to 5 short answers, a few words each, the one you'd suggest first. They show under your reply as buttons at once; it isn't a proposal. Never offer 'Something else' or 'Other': the chat always adds it. When the answers are approaches with a trade-off, give each a why and a wrong_if and don't also list them in your words, since each shows as a card holding both; when they are dates, give each its day; name your pick in recommended. Skip it for a question only they can answer in their own words. Beside a chart or card you showed, offer the two or three next steps the person would most likely take, worded as what they'd say.",
    args: {
      options: { description: "The answers, the suggested one first.", list: { max: 5 }, fields: {
        answer: { description: "The answer, a few words." },
        why: { description: "One short sentence: what this choice gets them.", optional: true },
        wrong_if: { description: "When it's the wrong pick, as a clause: 'too few visitors buy'.", optional: true },
        day: { description: "The day this answer means, when the answers are dates.", date: true, optional: true } } },
      recommended: { description: "The answer you'd pick, word for word, when you have a view.", optional: true, max: 80 },
    },
  }),
  show: (_request, args) => {
    const about: Record<string, ChoiceAbout> = {};
    const choices: string[] = [];
    for (const item of records(args.options, "answer")) {
      const answer = textOf(item.answer, 80);
      if (!answer || otherwise.test(answer) || choices.length === 5 || choices.some((choice) => lower(choice) === lower(answer))) continue;
      choices.push(answer);
      const detail = Object.entries({ why: textOf(item.why, 160), wrongIf: textOf(item.wrong_if, 160), day: isDay(item.day) ? item.day : undefined })
        .filter(([, value]) => value);
      if (detail.length) about[answer] = Object.fromEntries(detail) as ChoiceAbout;
    }
    if (choices.length < 2) return undefined;
    const recommended = choices.find((choice) => lower(choice) === lower(textOf(args.recommended, 80) ?? ""));
    const display: Display = { choices };
    if (Object.keys(about).length) display.about = about;
    if (recommended) display.recommended = recommended;
    return display;
  },
};
export const show_widgets: CommandDef = {
  needs: [],
  // Widgets only point at the person's own records, so a routine's report may show them; another agent's question can't.
  when: (request) => !request.asked && (widgetsHere(request).length > 0 || canUse(request.agent, "see-tasks") && openTasks(request).length > 0),
  spec: (request) => {
    const here = widgetsHere(request);
    const tasks = canUse(request.agent, "see-tasks") ? openTitles(request) : [];
    return {
      shows: true,
      description: "Show the person live widgets or open tasks from your places inside your reply, where they can log a value, tick a habit or finish a task without leaving the chat.",
      progress: "Bringing it here",
      prompt: "When the person asks how something on their pages is going (a tracker, habit, goal, countdown, checklist or milestones) or what's open or late, answer in a sentence or two and call show_widgets with what holds the answer, so they can act on it here. In a report, show the widget or tasks your main point is about. They show under your reply at once; it isn't a proposal, so say “here's your…”, never “I suggest”. You may also make one proposal in the same reply.",
      args: {
        ...here.length > 0 && { widgets: { description: "Widgets from the pages where you work, by the title the page lines give them, and their place.", list: { max: 3 }, optional: true, fields: {
          title: { description: "The widget's title.", oneOf: [...new Set(here.map((item) => item.title))] },
          place: { description: "Its place.", oneOf: [...new Set(here.map((item) => item.name))], show: true, optional: true } } } },
        ...tasks.length > 0 && { tasks: { description: "Exact titles of open tasks to show.", list: { max: 8 }, oneOf: tasks, optional: true } },
      },
    };
  },
  show: (request, args) => {
    const here = widgetsHere(request);
    const blocks = records(args.widgets, "title").flatMap(({ title, place }) => {
      const named = here.filter((item) => lower(item.title) === lower(title ?? ""));
      const found = named.find((item) => lower(item.name) === lower(place ?? "")) ?? named[0];
      return found ? [{ place: found.place, id: found.block.id }] : [];
    }).filter((item, index, all) => all.findIndex((other) => other.place === item.place && other.id === item.id) === index).slice(0, 3);
    const open = canUse(request.agent, "see-tasks") ? openTasks(request) : [];
    const taskIds = [...new Set(texts(args.tasks).flatMap((title) => open.find((task) => lower(task.title) === lower(title))?.id ?? []))].slice(0, 8);
    return blocks.length || taskIds.length ? { ...blocks.length ? { blocks } : {}, ...taskIds.length ? { taskIds } : {} } : undefined;
  },
};

// Visual replies (agents-design D90): numbers the app holds draw from their records, and numbers from elsewhere draw
// as a chart the app lays out and colours. The agent's words give the finding; the visual holds the numbers.
export const show_computers: CommandDef = {
  needs: [],
  // In a chat you're in, for now: routines' reports keep to widgets. The function offers it only while the account has
  // a computer, and once computer_status ran (`withRoster`, `after`).
  when: (request) => !request.routine && !request.asked,
  spec: () => ({
    shows: true,
    after: "computer_status",
    description: "Show a live card per computer under your reply: its memory and every drive as bars, coloured when they run low, kept current from what each computer reports.",
    progress: "Bringing your computers here",
    prompt: "When the person asks how their computers are doing (free space, memory, whether they're on), read computer_status, then call show_computers with the ones they asked about and say in a sentence what matters most, such as the drive that's nearly full. The card shows every number, so don't list them.",
    args: { computers: { description: "The computers to show, by the names the list gives them; all of them when the person asked about all.", list: { max: 20 } } },
  }),
  show: (_request, args) => {
    const names = texts(args.computers).map((name) => name.trim())
      .filter((name, index, all) => name && all.findIndex((other) => lower(other) === lower(name)) === index);
    return names.length ? { computers: names.slice(0, 20) } : undefined;
  },
};

const chartKinds = ["bars", "meter", "line", "table"] as const;
/** "€1,149", "79.4 kg" or "79,4" as a number: the model is asked for plain digits, so a lone comma before one or two digits is a decimal one. */
export function numberOf(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const digits = /-?\d[\d,]*(?:\.\d+)?/.exec(value.replace(/\s/g, ""))?.[0];
  if (!digits) return undefined;
  const number = Number(/^-?\d+,\d{1,2}$/.test(digits) ? digits.replace(",", ".") : digits.replace(/,/g, ""));
  return Number.isFinite(number) ? number : undefined;
}
export const show_chart: CommandDef = {
  needs: [],
  when: (request) => !request.routine && !request.asked,
  spec: () => ({
    shows: true,
    description: "Draw numbers you found outside the person's records (the web, a file, a sum) as a chart under your reply: bars, a meter, a line or a table. The app lays it out and colours it.",
    progress: "Drawing a chart",
    prompt: "When your answer rests on three or more numbers from the web, a file or your own sums, call show_chart instead of writing them out: bars to compare a few things, meter for how much of a total is used, line for change over time, table for options with several facts each. Give a limit when the person or the data sets one (a budget, a goal), and best when you recommend one. Then say in a sentence what the chart means; don't repeat its numbers. For the person's own trackers, tasks and computers, show those instead.",
    args: {
      kind: { description: "bars, meter, line or table.", oneOf: [...chartKinds], show: true },
      title: { description: "A short title: what is measured, such as “Price today”.", max: 60 },
      items: { description: "The bars, the line's points in order, the meter's one value, or the table's rows.", list: { max: 12 }, fields: {
        label: { description: "Its name: an option, a month, a row's first cell." },
        value: { description: "Its number in plain digits, such as 1149 or 79.4; a table row may leave it out.", optional: true },
        note: { description: "A few words under the label, such as “32 GB · 14 in”.", optional: true },
        cells: { description: "A table row's other cells in column order, separated by “ | ”.", optional: true } } },
      columns: { description: "A table's column names, the first one over the labels.", list: { max: 6 }, optional: true },
      unit: { description: "The values' unit, such as €, kg, GB or h.", optional: true, max: 12 },
      source: { description: "Where the numbers come from: a site, a file's name.", optional: true, max: 60 },
      limit: { description: "A line the values shouldn't cross, set by the person or the data (a budget, a goal), in plain digits.", optional: true, max: 20 },
      limit_label: { description: "What the limit is, such as “your budget”.", optional: true, max: 40 },
      bad: { description: "Which side of the limit is bad: above (a budget, the default) or below (a goal to reach).", oneOf: ["above", "below"], show: true, optional: true },
      total: { description: "A meter's whole, such as the budget its value is spent from, in plain digits.", optional: true, max: 20 },
      mark: { description: "Where a meter's value should be by now, such as the month's share of the budget, in plain digits.", optional: true, max: 20 },
      mark_label: { description: "What the mark is, such as “day 6”.", optional: true, max: 40 },
      best: { description: "The label of the item you recommend; it's marked.", optional: true, max: 80 },
    },
  }),
  show: (_request, args) => {
    const kind = chartKinds.find((item) => item === args.kind);
    const title = textOf(args.title, 60);
    if (!kind || !title) return undefined;
    const items = records(args.items, "label").flatMap((item): Chart["items"] => {
      const label = textOf(item.label, 60), value = numberOf(item.value), note = textOf(item.note, 60);
      const cells = kind === "table" ? (textOf(item.cells, 200)?.split("|").map((cell) => cell.trim().slice(0, 40)) ?? []) : [];
      if (!label || (kind !== "table" && value === undefined)) return [];
      return [{ label, ...value !== undefined && { value }, ...note && { note }, ...cells.length ? { cells } : {} }];
    }).filter((item, index, all) => all.findIndex((other) => lower(other.label) === lower(item.label)) === index).slice(0, 12);
    const total = numberOf(args.total), limit = numberOf(args.limit), mark = numberOf(args.mark);
    if (kind === "meter" ? !items.length || !total || total <= 0 : items.length < (kind === "table" ? 1 : 2)) return undefined;
    const best = items.find((item) => lower(item.label) === lower(textOf(args.best, 80) ?? ""))?.label;
    const columns = kind === "table" ? texts(args.columns).map((column) => column.trim().slice(0, 30)).filter(Boolean).slice(0, 6) : [];
    const unit = textOf(args.unit, 12), source = textOf(args.source, 60), limitLabel = textOf(args.limit_label, 40), markLabel = textOf(args.mark_label, 40);
    const chart: Chart = { kind, title, items: kind === "meter" ? items.slice(0, 1) : items, ...unit && { unit }, ...source && { source },
      ...columns.length ? { columns } : {}, ...best && { best },
      ...limit !== undefined && kind !== "table" && { limit: { value: limit, ...limitLabel && { label: limitLabel }, bad: args.bad === "below" ? "below" as const : "above" as const } },
      ...kind === "meter" && { total }, ...kind === "meter" && mark !== undefined && mark > 0 && { mark: { value: mark, ...markLabel && { label: markLabel } } } };
    return { chart };
  },
};

/** The agent's projects whose plan it may show (D91): its project places, when it may see tasks. */
const plannable = (request: Request) => canUse(request.agent, "see-tasks")
  ? [...request.workspace.places].filter(([, home]) => home.projectId && !home.topicId) : [];
/** A fork as the model writes it, "Valid: go to step 3 | Expired: renew it first", as two or three ways on. */
const forkOf = (value: unknown) => {
  const ways = (textOf(value, 200) ?? "").split("|").flatMap((part) => {
    const [label, ...then] = part.split(":");
    const said = then.join(":").trim();
    return label.trim() && said ? [{ label: label.trim().slice(0, 30), then: said.slice(0, 80) }] : [];
  }).slice(0, 3);
  return ways.length >= 2 ? ways : undefined;
};
// Diagrams (agents-design D91): shapes the app draws, as charts are (D90). A project's plan is drawn from its own
// tasks, live; steps and dated events come from the agent, as a chart's numbers do.
export const show_diagram: CommandDef = {
  needs: [],
  when: (request) => !request.routine && !request.asked,
  spec: (request) => {
    const projects = plannable(request).map(([name]) => name);
    return {
      shows: true,
      description: "Draw a diagram under your reply: a project's plan from its own tasks (live, tickable), steps to follow in order with any fork, or dated events on a timeline.",
      progress: "Drawing it out",
      prompt: `When a plan, a how-to or a sequence of dates is clearer drawn than listed, call show_diagram and say in a sentence what matters in it, without repeating its steps.${projects.length ? " For how one of your projects is going or what comes next in it, show its plan." : ""} Use steps for how to do something, with a fork where it depends on an answer, and a timeline for dates that aren't tasks yet.`,
      args: {
        kind: { description: `${projects.length ? "plan (one of your projects, from its tasks), " : ""}steps (in order) or timeline (dated events).`,
          oneOf: [...projects.length ? ["plan"] : [], "steps", "timeline"], show: true },
        ...projects.length > 0 && { project: { description: "For a plan: the project, as your places name it.", oneOf: projects, show: true, optional: true } },
        title: { description: "For steps or a timeline: a short title, such as “Renew a passport”.", optional: true, max: 60 },
        items: { description: "For steps or a timeline: the steps in order, or the events.", list: { max: 10 }, optional: true, fields: {
          title: { description: "The step or event, a few words." },
          day: { description: "An event's day.", date: true, optional: true },
          note: { description: "A few words under it: how long, how much, where.", optional: true },
          fork: { description: "Where a step depends on an answer, the ways on, “Valid: go to step 3 | Expired: renew it first”.", optional: true } } },
      },
    };
  },
  show: (request, args) => {
    if (args.kind === "plan") {
      const home = plannable(request).find(([name]) => lower(name) === lower(textOf(args.project, 200) ?? ""))?.[1];
      return home ? { diagram: { kind: "plan", place: homeKey(home) } } : undefined;
    }
    const title = textOf(args.title, 60);
    const items = records(args.items, "title").flatMap((item) => {
      const said = textOf(item.title, 80), note = textOf(item.note, 80);
      return said ? [{ title: said, ...note && { note }, day: isDay(item.day) ? item.day : undefined, fork: forkOf(item.fork) }] : [];
    }).slice(0, 10);
    let diagram: Diagram | undefined;
    if (args.kind === "steps" && title && items.length >= 2)
      diagram = { kind: "steps", title, steps: items.map(({ title: step, note, fork }) => ({ title: step, ...note && { note }, ...fork && { fork } })) };
    const dated = items.filter((item) => item.day).sort((a, b) => a.day!.localeCompare(b.day!));
    if (args.kind === "timeline" && title && dated.length >= 2)
      diagram = { kind: "timeline", title, events: dated.map(({ title: event, note, day }) => ({ day: day!, title: event, ...note && { note } })) };
    return diagram && { diagram };
  },
};

/** What each rung lets the agent do, as the model is told when it asks for one (D83). */
const rungs: Record<Exclude<CalendarLevel, "off">, string> = {
  free: "free: see when they're busy or free, no titles (to say when something fits)",
  events: "events: read their events' titles and times (to say what's on)",
  add: "add: read events and hand them dates with an Add to Google Calendar button (to put tasks in it)",
};
// An agent without enough Google Calendar access asks for it (agents-design D83): a card under its reply, where one
// tap gives it that rung, in a chat you're in and in builds that offer the calendar. It asks; you grant.
export const ask_calendar_access: CommandDef = {
  needs: [],
  when: (request) => !!request.offers?.calendar && !request.routine && !request.asked && !request.form && calendarAccess(request.agent).level !== "add",
  spec: (request) => {
    const above = calendarLevels.slice(calendarLevels.indexOf(calendarAccess(request.agent).level) + 1) as Exclude<CalendarLevel, "off">[];
    return {
      shows: true,
      description: "Ask the person to let you use their Google Calendar at a rung you don't have yet. It shows a card under your reply where they allow it in one tap.",
      progress: "Asking for your calendar",
      prompt: `When the person asks something only their Google Calendar answers (what's on, when they're free, putting tasks in it) and your tools can't do it, say in one sentence that you can't see their calendar yet, and call ask_calendar_access with the least you need. Rungs: ${above.map((level) => rungs[level]).join("; ")}. Never guess what's on their calendar.`,
      args: { level: { description: "The rung you need.", oneOf: above } },
    };
  },
  show: (request, args) => {
    const level = calendarLevels.find((item) => item !== "off" && item === args.level);
    return level && calendarLevels.indexOf(level) > calendarLevels.indexOf(calendarAccess(request.agent).level) ? { calendar: level } : undefined;
  },
};
