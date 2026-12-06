// The diagrams a reply draws (agents-design D91), as charts are drawn (D90): a project's plan from its own tasks, live,
// so a step ticks here as on the page; steps to follow in order, a fork where one depends on an answer; and dated
// events on a timeline around today. The agent fills in titles and dates; the app lays them out.
// Styles: `src/styles/reply-visuals.css`.
import { Check } from "lucide-react";
import { useApp, useView } from "../appContext.ts";
import { daysBetween, formatDate } from "../dates.ts";
import type { Diagram, Task } from "../model.ts";
import { parseHome, tabKey } from "../place.ts";

/** "Tue 8 Dec". */
const dayOf = (day: string) => formatDate(new Date(`${day}T12:00:00`), { weekday: "short", day: "numeric", month: "short" });
/** The most steps a plan draws: the last two done and what's open, earliest first. */
const planSize = 9;

/** Dated first, by day; undated after, in the order they were made. */
const byDue = (a: Task, b: Task) => !a.due ? (b.due ? 1 : 0) : !b.due ? -1 : a.due.localeCompare(b.due);

function Plan({ place }: { place: string }) {
  const { actions } = useApp();
  const data = useView((view) => view.data);
  const today = useView((view) => view.today);
  const home = parseHome(place);
  const project = home.kind === "project" ? data.projects.find((item) => item.id === home.id && !item.archived) : undefined;
  if (!project || home.kind !== "project") return <p className="message-gone">The project shown here is gone.</p>;
  const all = data.tasks.filter((task) => task.projectId === project.id);
  const done = all.filter((task) => task.done).sort(byDue).slice(-2);
  const open = all.filter((task) => !task.done).sort(byDue);
  const steps = [...done, ...open].sort(byDue).slice(0, planSize);
  // Today sits before the first step not yet behind it, when there's something on both sides.
  const now = steps.findIndex((task) => !task.done && (!task.due || task.due >= today));
  return (
    <figure className="visual-card" data-kind="diagram">
      <header className="visual-head"><b>{project.title}</b><span className="visual-aside">{all.filter((task) => task.done).length} of {all.length} done</span></header>
      <div className="visual-body">
        {steps.length ? (
          <ol className="visual-timeline">
            {steps.map((task, index) => {
              const late = !task.done && !!task.due && task.due < today;
              return (
                <li key={task.id} data-state={task.done ? "done" : late ? "late" : undefined} data-now={index === now && index > 0 || undefined}>
                  <button type="button" className="visual-tick-box" aria-pressed={task.done} aria-label={`${task.done ? "Not done" : "Done"}: ${task.title}`}
                    onClick={() => actions.toggleTask(task)}>{task.done && <Check size={12} />}</button>
                  <button type="button" className="visual-step-title" onClick={() => actions.editTask(task)}>{task.title}</button>
                  {task.due && <span className="visual-when">{late ? `${daysBetween(task.due, today)} ${daysBetween(task.due, today) === 1 ? "day" : "days"} late` : dayOf(task.due)}</span>}
                </li>
              );
            })}
          </ol>
        ) : <p className="visual-note">No tasks in it yet.</p>}
      </div>
      <footer className="visual-foot">
        {open.length + done.length > steps.length && <span>{open.length + done.length - steps.length} more on its page · </span>}
        <button type="button" className="text-button" onClick={() => actions.openTab(tabKey({ kind: "project", id: project.id }))}>Open project</button>
      </footer>
    </figure>
  );
}

/** A diagram a reply shows (D91), drawn by its kind. */
export function ReplyDiagram({ diagram, today }: { diagram: Diagram; today: string }) {
  if (diagram.kind === "plan") return <Plan place={diagram.place} />;
  if (diagram.kind === "steps") return (
    <figure className="visual-card" data-kind="diagram">
      <header className="visual-head"><b>{diagram.title}</b><span className="visual-aside">{diagram.steps.length} steps</span></header>
      <div className="visual-body">
        <ol className="visual-steps">
          {diagram.steps.map((step, index) => (
            <li key={index}>
              <span>{step.title}{step.note && <small>{step.note}</small>}</span>
              {step.fork && <div className="visual-fork">{step.fork.map((way) => <div key={way.label}><b>{way.label}</b>{way.then}</div>)}</div>}
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
  const now = diagram.events.findIndex((event) => event.day >= today);
  return (
    <figure className="visual-card" data-kind="diagram">
      <header className="visual-head"><b>{diagram.title}</b><span className="visual-aside">{dayOf(diagram.events[0].day)} to {dayOf(diagram.events.at(-1)!.day)}</span></header>
      <div className="visual-body">
        <ol className="visual-timeline">
          {diagram.events.map((event, index) => (
            <li key={`${event.day}/${event.title}`} data-state={event.day < today ? "past" : undefined} data-now={index === now && index > 0 || undefined}>
              <i className="visual-dot-mark" aria-hidden="true" />
              <span className="visual-step-title">{event.title}{event.note && <small>{event.note}</small>}</span>
              <span className="visual-when">{dayOf(event.day)}</span>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
