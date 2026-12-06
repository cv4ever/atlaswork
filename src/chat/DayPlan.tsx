// A day's plan drawn as the day (agents-design D92): when an agent proposes times on one day (`plan_day`, D75), its card
// shows those hours with what the plan puts in them beside what already holds them (your timed tasks that day and,
// when Today read them, your calendar's busy events), so you see the day before you apply it. Proposed blocks are
// dashed until applied. Styles: `.day-plan` in `src/styles/reply-visuals.css`.
import { useUi, useView } from "../appContext.ts";
import { formatDate } from "../dates.ts";
import { clockOf, lengthOf, minuteNow, minuteOf } from "../today/day.ts";
import type { Reschedule } from "../today/day.ts";

type Block = { key: string; title: string; from: number; to: number; kind: "plan" | "task" | "event"; why?: string; lane?: number };

/** Each hour is this tall, in pixels. */
const hour = 36;

/** Two lanes at most: a block that starts before the last one in a lane ends rides the next. */
function laned(blocks: Block[]) {
  const ends: number[] = [];
  return blocks.sort((a, b) => a.from - b.from).map((block) => {
    const lane = ends.findIndex((end) => end <= block.from);
    const at = lane === -1 ? Math.min(ends.length, 1) : lane;
    ends[at] = Math.max(ends[at] ?? 0, block.to);
    return { ...block, lane: at };
  });
}

export function DayPlan({ changes, pending }: { changes: Reschedule[]; pending: boolean }) {
  const tasks = useView((view) => view.data.tasks);
  const today = useView((view) => view.today);
  const clock = useView((view) => view.now);
  const day = changes[0].to;
  const events = useUi((state) => state.dayEvents.day === day ? state.dayEvents.events : undefined);
  const planned = new Set(changes.map((change) => change.taskId));
  const blocks = laned([
    ...changes.map((change): Block => {
      const from = minuteOf(change.at)!, task = tasks.find((item) => item.id === change.taskId);
      return { key: change.taskId, title: change.title, from, to: from + lengthOf(task ?? {}), kind: "plan", why: change.why };
    }),
    ...tasks.filter((task) => !task.done && task.due === day && !planned.has(task.id) && minuteOf(task.at) !== null).map((task): Block => {
      const from = minuteOf(task.at)!;
      return { key: task.id, title: task.title, from, to: from + lengthOf(task), kind: "task" };
    }),
    ...(events ?? []).filter((event) => !event.allDay && event.busy).map((event, index): Block =>
      ({ key: `event-${index}`, title: event.title, from: event.from, to: event.to, kind: "event" })),
  ]);
  const first = Math.max(0, Math.floor(Math.min(...blocks.map((block) => block.from)) / 60) - 1) * 60;
  const last = Math.min(24, Math.max(Math.ceil(Math.max(...blocks.map((block) => block.to)) / 60) + 1, first / 60 + 4)) * 60;
  const y = (minute: number) => (minute - first) / 60 * hour;
  const now = day === today ? minuteNow(clock) : null;
  const twoLanes = blocks.some((block) => block.lane === 1);
  return (
    <figure className="day-plan" aria-label={`${formatDate(new Date(`${day}T12:00:00`), { weekday: "long", day: "numeric", month: "long" })} as planned`}>
      <div className="day-plan-hours" style={{ height: y(last) }}>
        {Array.from({ length: (last - first) / 60 }, (_, index) => (
          <span key={index} style={{ top: index * hour }}>{clockOf(first + index * 60)}</span>
        ))}
        {now !== null && now > first && now < last && <i className="day-plan-now" style={{ top: y(now) }} aria-hidden="true" />}
        {blocks.map((block) => (
          <div key={block.key} className="day-plan-block" data-kind={block.kind} data-pending={block.kind === "plan" && pending || undefined}
            data-lane={twoLanes ? block.lane : undefined} style={{ top: y(block.from), height: Math.max(y(block.to) - y(block.from) - 2, 14) }}
            title={[`${clockOf(block.from)}–${clockOf(block.to)} ${block.title}`, block.why].filter(Boolean).join("\n")}>
            <b>{block.title}</b>{block.to - block.from >= 45 && <small>{clockOf(block.from)}</small>}
          </div>
        ))}
      </div>
      <figcaption className="day-plan-key">
        <span data-kind="plan" data-pending={pending || undefined}>{pending ? "Proposed" : "Planned"}</span>
        {blocks.some((block) => block.kind === "task") && <span data-kind="task">Already there</span>}
        {blocks.some((block) => block.kind === "event") && <span data-kind="event">Calendar</span>}
      </figcaption>
    </figure>
  );
}
