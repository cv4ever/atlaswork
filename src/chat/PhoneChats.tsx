// The phone's Chat (agents-design D87, Carlos's C1 of 2026-12-05): a list of the people you talk to, the way a
// messaging app opens. Who waits on you comes first, with the attention ring, its count and what they asked; then
// every other chat, newest first, each with its last line and when. All, Needs you and Rooms filter it, search finds a
// chat by name, and a row opens that conversation, whose header leads back here. Larger screens keep the side panel.
import { useState } from "react";
import type { CSSProperties } from "react";
import { Search, SquarePen, X } from "lucide-react";
import { needsYou } from "../agents.ts";
import type { Presence } from "../agents.ts";
import { useApp, useView } from "../appContext.ts";
import { AvatarStack } from "../AvatarStack.tsx";
import { usePortraitSrc } from "../crewStyle.ts";
import { dayLabel, formatDate } from "../dates.ts";
import { Emblem } from "../Emblem.tsx";
import { Tip } from "../Popups.tsx";
import type { ChatEntry } from "../view.ts";

type Filter = "all" | "needs" | "rooms";

/** What a waiting chat's row says: the question asked, how many changes wait, or what stopped the agent. */
const waitingLine = (presence: Presence, chat: ChatEntry) => presence.kind === "question" ? presence.text
  : presence.kind === "stuck" ? presence.reason
  : presence.kind === "approval" ? (chat.last && chat.last.by !== "You" ? chat.last.text : `${presence.count} to review`) : "";

export function PhoneChats() {
  const portraitSrc = usePortraitSrc();
  const { actions } = useApp();
  const chats = useView((view) => view.chat.chats);
  const roster = useView((view) => view.chat.roster);
  const domains = useView((view) => view.domains);
  const now = useView((view) => view.now);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState<string | null>(null);
  const waiting = new Map(roster.filter((entry) => needsYou(entry.presence)).map((entry) => [entry.thread, entry.presence]));
  const found = query?.trim().toLocaleLowerCase() ?? "";
  const shown = chats.filter((chat) => (filter !== "needs" || waiting.has(chat.id)) && (filter !== "rooms" || chat.kind === "room")
    && (!found || `${chat.label} ${chat.detail}`.toLocaleLowerCase().includes(found)));
  const first = shown.filter((chat) => waiting.has(chat.id));
  const rest = shown.filter((chat) => !waiting.has(chat.id)).sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
  // When it was: the time today, then Yesterday, then the day.
  const when = (at?: string) => {
    const day = at ? dayLabel(at, now) : "";
    return day === "Today" ? formatDate(new Date(at!), { hour: "2-digit", minute: "2-digit" }) : day === "Earlier" ? "" : day;
  };
  const row = (chat: ChatEntry) => {
    const presence = waiting.get(chat.id);
    const domain = chat.domain ? domains.find((item) => item.name === chat.domain) : undefined;
    const count = presence ? presence.kind === "approval" ? presence.count : 1 : chat.unread;
    const line = presence ? waitingLine(presence, chat)
      : chat.last ? (chat.last.by === "You" || chat.agents.length > 1 ? `${chat.last.by}: ${chat.last.text}` : chat.last.text) : chat.detail;
    return (
      <li key={chat.id}>
        <button className="phone-chat-row" data-wait={presence ? "" : undefined} style={{ "--hue": chat.hue ?? "var(--accent)" } as CSSProperties}
          onClick={() => actions.chatWith(chat.id)}>
          <span className="phone-chat-face">
            {chat.agents.length === 1 ? <img src={portraitSrc(chat.agents[0])} alt="" /> : <AvatarStack agents={chat.agents.slice(0, 2)} size={34} />}
            {count > 0 && <b className={presence ? "phone-chat-count" : "phone-chat-unread"}>{count}</b>}
          </span>
          <span className="phone-chat-text">
            <strong>{chat.label}{domain && <span className="phone-chat-emblem" aria-label={domain.name}><Emblem emoji={domain.emoji} /></span>}</strong>
            <small>{line}</small>
          </span>
          <time className="phone-chat-when">{when(chat.last?.at)}</time>
        </button>
      </li>
    );
  };
  return (
    // In the chat panel's place (`agent-panel`: full screen on a phone, the side column on larger screens).
    <section className="agent-panel phone-chats" aria-label="Chats">
      <header className="phone-chats-head">
        <h1>Chats</h1>
        <Tip label="Find a chat"><button className="icon-button" aria-label="Find a chat" aria-pressed={query !== null}
          onClick={() => setQuery(query === null ? "" : null)}><Search size={18} /></button></Tip>
        <Tip label="Start a room: several agents in one conversation"><button className="icon-button" aria-label="Start a room" onClick={() => actions.newRoom()}>
          <SquarePen size={18} /></button></Tip>
        <Tip label="Close"><button className="icon-button" aria-label="Close chats" onClick={actions.closePanel}><X size={18} /></button></Tip>
      </header>
      {query !== null && (
        <input className="phone-chats-find" type="search" ref={(input) => input?.focus()} value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a chat or agent" aria-label="Find a chat or agent" />
      )}
      <div className="phone-chats-filters" role="radiogroup" aria-label="Show">
        {([["all", "All"], ["needs", waiting.size ? `Needs you · ${waiting.size}` : "Needs you"], ["rooms", "Rooms"]] as const).map(([value, label]) => (
          <button key={value} role="radio" aria-checked={filter === value} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      {first.length > 0 && <><h2>Waiting on you</h2><ul>{first.map(row)}</ul></>}
      {rest.length > 0 && <><h2>{first.length ? "Recent" : "Your chats"}</h2><ul>{rest.map(row)}</ul></>}
      {!shown.length && <p className="phone-chats-empty">{found ? `No chat or agent called “${query!.trim()}”.` : filter === "needs" ? "Nobody is waiting on you." : "No rooms yet."}</p>}
    </section>
  );
}
