// One domain page, three sections: what's growing (its projects beside the domain agent's ideas), every next step,
// and everything kept. Its masthead is the project masthead's band (docs/page-design.md): the emoji on a tile, the name
// with its edit pencil and the actions (Customize, the domain agent's face to chat); under them, the intention with
// the sections as tabs on its right.
import { useRef } from "react";
import type { CSSProperties } from "react";
import { ChevronRight, CircleCheck, LayoutGrid, Link2, MessageCircle, Plus, Search, SlidersHorizontal } from "lucide-react";
import { agentById, nearestThread, stewardOf } from "./agents.ts";
import { useApp, useView } from "./appContext.ts";
import { BriefBubble, BriefNote } from "./BriefView.tsx";
import { isSpeaking } from "./brief.ts";
import { AvatarStack } from "./AvatarStack.tsx";
import { atlasId } from "./model.ts";
import { usePortraitSrc } from "./crewStyle.ts";
import { formatDate } from "./dates.ts";
import { projectInk } from "./look.ts";
import { shownBlocks } from "./blocks.ts";
import type { Note, Task } from "./model.ts";
import PageGrid from "./PageGrid.tsx";
import { pacedProjects } from "./pageGrid/paced.ts";
import type { PacedProject } from "./pageGrid/paced.ts";
import { TaskRows } from "./pageGrid/TaskRows.tsx";
import { plural } from "./dataBlocks/parts.tsx";
import Plant from "./Plant.tsx";
import { domainKey, homeKey, placeName, tabKey } from "./place.ts";
import { ResourceGrid } from "./Resources.tsx";
import { ideasFor } from "./starterProjects.ts";
import type { ShownDomain } from "./view.ts";
import * as workspace from "./workspace.ts";
import { PageBand } from "./PageBand.tsx";
import { countUsage } from "./usage.ts";
import { Tip } from "./Popups.tsx";
import { Emblem } from "./Emblem.tsx";

/**
 * The top of a domain's Overview (agents-design D62, Carlos's V1 of 2026-12-06): what grows there as cards, each with
 * its pace and next step, then a dashed New project card, and under them the finished ones in bloom on a shelf; beside
 * them the domain's agent, whose face is the page's chat button, asks whether to start another, with its ideas
 * (`ideasFor`) as the answers, each opening the project dialog filled in from it, and Something else opening its chat
 * with a request for another idea written in. While that agent speaks in the brief just above, its face gives way to a
 * speech mark (one face per agent).
 */
function DomainGarden({ domain, speaker }: { domain: ShownDomain; speaker?: string }) {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const data = useView((view) => view.data);
  const today = useView((view) => view.today);
  const tasks = useView((view) => view.visible.tasks);
  const area = domain.name;
  const keeper = stewardOf(data, area);
  const agent = keeper ?? agentById(data, atlasId)!;
  const ideas = ideasFor(data, area);
  const paced = pacedProjects(domain.projects, tasks, today);
  const growing = paced.filter((entry) => !entry.done);
  const finished = paced.filter((entry) => entry.done);
  const behind = growing.filter((entry) => entry.pace.behind).length;
  const lead = growing[0];
  const question = !paced.length ? `Nothing growing in ${area} yet. Want to start with one of these?`
    : !lead ? `Everything in ${area} is done. What grows next?`
    : growing.length === 1
      ? `${lead.project.title} ${!lead.next ? "has no next step yet" : lead.pace.behind ? "is behind" : "is on track"}. Want a second project alongside it?`
    : `${growing.length} projects growing${behind ? `, ${behind} behind` : ""}. Room for one more?`;
  const ask = () => {
    void actions.updateSession({ chatDraft: `Suggest one project for ${area} that fits what I keep here: what done looks like, by when, and the first steps.` });
    actions.chatWith(nearestThread(data, area));
  };
  return (
    <section className="domain-garden" aria-labelledby="domain-garden-title">
      <div className="garden-beds">
        <header className="garden-head">
          <h2 id="domain-garden-title">Growing</h2>
          <span>{plural(growing.length, "project")}</span>
          <button type="button" className="text-button" onClick={() => actions.openTab("projects")}>Garden view</button>
        </header>
        <ul className="garden-cards">
          {growing.map((entry) => <GardenCard key={entry.project.id} entry={entry} tasks={tasks} />)}
          <li><button type="button" className="garden-new" onClick={() => actions.newProject(area)}>
            <span className="garden-new-plus" aria-hidden="true"><Plus size={18} /></span>
            <strong>New project</strong>
            {/* Phones draw New project as one slim row, so its line is shorter there (A4, 2026-12-06). */}
            <small data-wide>{paced.length ? `Name it, or pick one of ${agent.name}'s ideas` : `The first one in ${area}`}</small>
            <small data-narrow>or pick an idea below</small>
          </button></li>
        </ul>
        {finished.length > 0 && <GardenShelf finished={finished} tasks={tasks} />}
      </div>
      <aside className="garden-agent" aria-label={`Ideas from ${agent.name}`}>
        <Tip label={keeper ? `Chat with ${agent.name}, who looks after ${area}` : `Chat with ${agent.name}`}>
          <button type="button" className="garden-agent-who" aria-label={`Chat with ${agent.name}`} onClick={() => actions.chatWith(nearestThread(data, area))}>
            <span className="garden-agent-face" aria-hidden="true">
              {agent.id !== speaker && <img src={portraitSrc(agent)} alt="" />}
              <span className="garden-agent-chat"><MessageCircle size={agent.id !== speaker ? 12 : 16} /></span>
            </span>
            <span><strong>{agent.name}</strong><small>{keeper ? `looks after ${area}` : "your guide"}</small></span>
          </button>
        </Tip>
        <div className="garden-bubble">
          <p>{question}</p>
          <ul className="garden-ideas">
            {ideas.map((idea) => (
              <li key={idea.title}><Tip label={idea.line}><button type="button" className="garden-idea"
                style={{ "--hue": `var(--${idea.color === "pine" ? "accent" : idea.color})` } as CSSProperties}
                onClick={() => actions.newProject(area, idea)}><span className="garden-idea-seed" aria-hidden="true" />{idea.title}</button></Tip></li>
            ))}
            <li><Tip label={`Ask ${agent.name} for an idea that fits what you keep here`}>
              <button type="button" className="garden-idea" data-own onClick={ask}>Something else…</button></Tip></li>
          </ul>
        </div>
      </aside>
    </section>
  );
}

/** How many finished projects stand on the shelf; older ones are counted and wait in Garden view. */
const shelfRoom = 6;

/**
 * The domain's finished projects in bloom on a wooden shelf (Carlos's H3 of 2026-12-06): each project's own plant, now
 * flowering in its colour, in a pot of that colour with its name and the day its last step was ticked under it; the
 * newest last, at most `shelfRoom`, then "n more". A flower nods under the pointer.
 */
function GardenShelf({ finished, tasks }: { finished: PacedProject[]; tasks: Task[] }) {
  const { actions } = useApp();
  const shelf = finished.map((entry) => ({ ...entry,
    on: tasks.reduce((last, task) => task.projectId === entry.project.id && task.updatedAt && task.updatedAt > last ? task.updatedAt : last, "") }))
    .sort((a, b) => a.on.localeCompare(b.on));
  const shown = shelf.slice(-shelfRoom);
  const more = shelf.length - shown.length;
  return (
    <section className="garden-shelf" aria-labelledby="garden-shelf-title">
      <header className="garden-head">
        <h2 id="garden-shelf-title">In bloom</h2>
        <span>{plural(finished.length, "finished project", "finished projects")}</span>
        {more > 0 && <button type="button" className="text-button" onClick={() => actions.openTab("projects")}>{more} more</button>}
      </header>
      <ul>
        {shown.map(({ project, pace, on }) => (
          <li key={project.id} style={{ "--hue": projectInk(project) } as CSSProperties}>
            <button type="button" onClick={() => actions.openTab(tabKey({ kind: "project", id: project.id }))}>
              <span className="shelf-plant" aria-hidden="true"><Plant stage={pace.stage} /></span>
              <span className="shelf-pot" aria-hidden="true" />
              <strong>{project.title}</strong>
              {on && <small>{formatDate(new Date(on), { day: "numeric", month: "short" })}</small>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One growing project in its domain's garden: its plant, name, steps and days left, its verdict, a bar and its next step to tick. */
function GardenCard({ entry: { project, pace, daysLeft, next }, tasks }: { entry: PacedProject; tasks: Task[] }) {
  const { actions } = useApp();
  const verdict = !next ? "No next step" : pace.behind || (daysLeft ?? 0) < 0 ? "Behind" : daysLeft !== undefined ? "On track" : undefined;
  const steps = pace.total ? `${pace.done} of ${plural(pace.total, "step")}` : "No steps yet";
  const left = daysLeft === undefined ? "no finish date" : daysLeft >= 0 ? `${plural(daysLeft, "day")} left` : `${plural(-daysLeft, "day")} past the finish`;
  return (
    <li className="garden-card" style={{ "--hue": projectInk(project) } as CSSProperties}>
      <button type="button" className="garden-card-head" onClick={() => actions.openTab(tabKey({ kind: "project", id: project.id }))}>
        <span className="project-pot" aria-hidden="true" title={pace.stage.label}><Plant stage={pace.stage} /></span>
        <span><strong>{project.title}</strong><small>{steps} · {left}</small></span>
        {verdict && <b className="garden-verdict" data-behind={verdict !== "On track" || undefined}>{verdict}</b>}
      </button>
      <span className="progress-track"><span style={{ transform: `scaleX(${pace.total ? pace.done / pace.total : 0})` }} /></span>
      {next ? <TaskRows tasks={[next]} limit={1} among={tasks.filter((task) => task.projectId === project.id)} />
        : <button type="button" className="secondary-button garden-add-step" onClick={() => actions.newTask(project.id)}><Plus size={14} />Add a step</button>}
    </li>
  );
}

export default function DomainPage({ domain: areaDomain }: { domain: ShownDomain }) {
  const { actions } = useApp();
  const data = useView((view) => view.data);
  const section = useView((view) => view.session.section);
  const filters = useView((view) => view.session.filters);
  const selected = useView((view) => view.session.domain);
  const live = useView((view) => view.visible);
  const brief = useView((view) => view.domainBrief);
  const briefState = useView((view) => view.briefState);
  const inPanel = useView((view) => view.inPanel);
  const blocks = useView((view) => view.screen.page.blocks);
  // Phones: a sideways swipe on the heading moves to the next or previous domain, in the header seeds' order (D59).
  // Only the heading takes it, so wide widgets keep their own sideways scroll.
  const domains = useView((view) => view.domains);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const area = areaDomain.name;
  const here = new Set(live.domainProjects.map((project) => project.id));
  const linkedIn = data.notes.filter((note) => !note.archived && note.domain !== selected && note.linkedProjectIds?.some((id) => here.has(id)));
  const kept = [...live.domainNotes, ...linkedIn];
  const words = (filters[section] || "").toLocaleLowerCase();
  const setWords = (value: string) => actions.updateSession({ filters: { ...filters, [section]: value } });
  const hushed = !!brief && inPanel.has(brief.agent.id);
  const state = briefState(domainKey(area));
  /** A linked resource's badge: its home, and whether that home is archived. */
  const homeLabel = (note: Note) => `${placeName(data, homeKey(note))}${workspace.homeArchived(data, note) ? " (archived)" : ""}`;
  const sections = [
    { id: "overview", label: "Overview", Icon: LayoutGrid, count: undefined },
    { id: "tasks", label: "Tasks", Icon: CircleCheck, count: live.domainTasks.filter((task) => !task.done).length },
    { id: "resources", label: "Resources", Icon: Link2, count: kept.length },
  ] as const;
  const keeper = stewardOf(data, area);
  const talker = keeper ?? agentById(data, atlasId)!;
  const speaking = !!brief && isSpeaking(brief, state, hushed);
  return (
    <div className="collection-page">
      {/* The page band: the emoji, the name with its pencil and the actions; under the name, the intention with the
          sections as tabs on its right, standing on the band's edge. A sideways swipe on it changes domain. */}
      <PageBand title={area} line={areaDomain.intention || "The projects growing in this domain."} tile={<Emblem emoji={areaDomain.emoji} />} hue={areaDomain.hue}
        className="domain-masthead" edit={{ label: `Edit ${area}`, onClick: () => actions.editDomain(area) }}
        heading={{
          "data-swipe": "",
          onPointerDown: (event) => { swipe.current = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY }; },
          onPointerCancel: () => { swipe.current = null; },
          onPointerUp: (event) => {
            const from = swipe.current;
            swipe.current = null;
            const dx = event.clientX - (from?.x ?? 0), dy = event.clientY - (from?.y ?? 0);
            if (!from || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 2 || domains.length < 2) return;
            const at = domains.findIndex((item) => item.name === area);
            countUsage("nav_swipe");
            actions.navigate(domainKey(domains[(at + (dx < 0 ? 1 : -1) + domains.length) % domains.length].name));
          },
        }}
        // The domain's agent (Atlas while it has none) is a face at the end of the actions on Tasks and Resources, its
        // words the tooltip; on the Overview its face in the garden's rail is the chat button instead (one face per
        // agent). While it speaks in the brief under the band, the face gives way to a speech mark. Who looks after it
        // changes behind the pencil.
        actions={<>
          {brief && !speaking && (
            <BriefNote brief={brief} hushed={hushed && brief.key !== state.dismissed} onState={(next) => actions.setBriefState(domainKey(area), next)} />)}
          {section === "overview" ? <Tip label="Customize this page"><button className="icon-button widgets-button" aria-label="Customize this page"
            onClick={() => actions.setUi({ modal: "widgets" })}><SlidersHorizontal size={18} /></button></Tip>
          : <Tip label={keeper ? `Chat with ${keeper.name}, who looks after ${area}` : `Chat with ${talker.name}`}>
            <button className="secondary-button crew-chat" aria-label={`Chat with ${talker.name}`} onClick={() => actions.chatWith(nearestThread(data, area))}>
              {speaking && brief?.agent.id === talker.id
                ? <span className="crew-chat-icon" aria-hidden="true"><MessageCircle size={16} /></span>
                : <AvatarStack agents={[talker]} size={26} />}
            </button>
          </Tip>}
        </>}
        foot={<div className="segmented-control domain-sections masthead-tabs" role="group" aria-label={`${area} sections`}>
          {sections.map(({ id, label, Icon, count }) => (
            <button key={id} aria-pressed={section === id} onClick={() => actions.navigateTo(id)}>
              <Icon size={16} />{label}{count !== undefined && <span className="crew-count">{count}</span>}
            </button>
          ))}
        </div>} />
      {/* What the agent has to say is page content, not the header's: it opens the page, on every section. */}
      {brief && speaking && (
        <BriefBubble brief={brief} state={state} onState={(next) => actions.setBriefState(domainKey(area), next)} onAct={actions.actOnBrief} />
      )}
      {section === "tasks" ? <>
        <div className="collection-toolbar">
          <label>
            <Search size={16} />
            <input aria-label="Filter tasks" placeholder="Find a task…" value={filters.tasks || ""} onChange={(event) => setWords(event.target.value)} />
          </label>
          <button className="text-button" onClick={() => actions.newTask()}><Plus size={14} />New task</button>
        </div>
        {[{ id: "", title: `Straight in ${area}`, color: "" }, ...live.domainProjects].map((group) => {
          const tasks = live.domainTasks.filter((task) => task.projectId === group.id && task.title.toLocaleLowerCase().includes(words));
          return tasks.length ? (
            <section className="task-group" key={group.id || "domain"}>
              {group.id ? (
                <button className="task-group-title" onClick={() => actions.openTab(tabKey({ kind: "project", id: group.id }))}>
                  <span className={`project-dot ${group.color}`} />{group.title}<ChevronRight size={14} />
                </button>
              ) : <div className="task-group-title">{group.title}</div>}
              <TaskRows tasks={tasks} limit={tasks.length} />
            </section>
          ) : null;
        })}
        {!live.domainTasks.some((task) => task.title.toLocaleLowerCase().includes(words)) && (
          <div className="empty-state">
            <Search size={24} />
            <h2>{words ? "No tasks match." : `No tasks in ${area} yet.`}</h2>
            <p>{words ? "Try another word, or add a new task." : "A little space for what's next."}</p>
          </div>
        )}
      </> : section === "resources" ? <>
        <div className="collection-toolbar">
          <label>
            <Search size={16} />
            <input aria-label="Filter resources" placeholder="Look through your shelf…" value={filters.resources || ""}
              onChange={(event) => setWords(event.target.value)} />
          </label>
          <button className="text-button" onClick={() => actions.openCapture(domainKey(area))}><Plus size={14} />Capture</button>
        </div>
        <ResourceGrid key={`all:${area}`} title={`Everything in ${area}`} onOpen={actions.openResource}
          items={kept.filter((note) => `${note.title} ${note.body} ${note.url ?? ""} ${note.source ?? ""}`.toLocaleLowerCase().includes(words))}
          from={(note) => note.domain !== selected ? homeLabel(note) : undefined}
          empty={words ? "Nothing matches. Try another word." : `Nothing kept in ${area} yet. Capture a link, a file, or a thought.`} />
      </> : <>
        <DomainGarden key={area} domain={areaDomain} speaker={speaking ? brief?.agent.id : undefined} />
        {/* Widgets added with Customize follow the garden; a domain starts with none (D62). */}
        {shownBlocks(blocks).length > 0 && <PageGrid blocks={shownBlocks(blocks)} domain={areaDomain} />}
      </>}
    </div>
  );
}
