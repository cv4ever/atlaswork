// A chat's earlier conversations as tear-off calendar leaves (agents-design D94). In the live chat they wait behind a
// small calendar leaf among the header's icons, its band over how many there are; a click drops them over the transcript
// (`EarlierLeaves`). While one is read the row stays open under the header with a dashed gap where that leaf hung,
// because it opened below as one big leaf: its date band, a dashed fold, then ruled paper with the conversation, and
// what came of it where the box was. Styles: chat-panel.css.
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { History } from "lucide-react";
import { formatDate } from "../dates.ts";
import type { ChatMessage } from "../model.ts";
import { Picker } from "../Popups.tsx";
import type { Sitting } from "../sittings.ts";
import { summaryOf, whenOf } from "./ConversationSwitcher.tsx";

const dayOf = (at: string | undefined, options: Intl.DateTimeFormatOptions) => at ? formatDate(new Date(at), options) : "Earlier";
const clockOf = (at?: string) => at ? formatDate(new Date(at), { hour: "2-digit", minute: "2-digit" }) : "";

/** One leaf's face: its date band over a dashed fold, its title, and what came of it. */
function LeafFace({ sitting, messages }: { sitting: Sitting; messages: readonly ChatMessage[] }) {
  return <>
    <span className="leaf-band">{dayOf(sitting.at, { weekday: "short", day: "numeric", month: "short" })}</span>
    <strong>{sitting.title}</strong>
    <small>{summaryOf(sitting, messages)}</small>
  </>;
}

/** The header's calendar leaf: how many earlier conversations there are, and a click drops them as leaves, newest first. */
export function EarlierLeaves({ past, hidden, messages, now, onRead }: {
  /** Earlier conversations, oldest first. */
  past: Sitting[];
  /** While one is read the row is open under the header, so the leaf steps aside. */
  hidden: boolean;
  messages: readonly ChatMessage[];
  now: number;
  onRead: (start: number) => void;
}) {
  if (hidden || !past.length) return null;
  const words = `${past.length} earlier ${past.length === 1 ? "conversation" : "conversations"}`;
  return (
    <Picker className="leaves-drop" label="Earlier conversations" tip={words}
      trigger={<button type="button" className="icon-button leaves-button" aria-label={words}>
        <span className="mini-leaf" aria-hidden="true"><span>{past.length > 9 ? "9+" : past.length}</span></span></button>}>
      {past.toReversed().map((sitting) => (
        <Menu.Item key={sitting.key} className="leaf" label={sitting.title} onClick={() => onRead(sitting.start)}
          aria-label={`${sitting.title}, ${whenOf(sitting.at, now)}: ${summaryOf(sitting, messages)}`}>
          <LeafFace sitting={sitting} messages={messages} />
        </Menu.Item>
      ))}
    </Picker>
  );
}

/** While one is read: every earlier conversation as a leaf, oldest first, a dashed gap where the open one hung, then Now. */
export function ConversationLeaves({ past, reading, messages, now, onRead }: {
  /** Earlier conversations, oldest first. */
  past: Sitting[];
  reading: Sitting;
  messages: readonly ChatMessage[];
  now: number;
  onRead: (start: number | null) => void;
}) {
  const row = useRef<HTMLElement>(null);
  // The row starts scrolled to the leaf being read.
  useEffect(() => {
    row.current?.querySelector(".leaf-gap")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [reading.start]);
  return (
    <nav ref={row} className="conversation-leaves" aria-label="Earlier conversations">
      {past.map((sitting) => sitting === reading
        ? <span key={sitting.key} className="leaf-gap" aria-hidden="true">{dayOf(sitting.at, { weekday: "short", day: "numeric" })}</span>
        : (
          <button key={sitting.key} type="button" className="leaf" onClick={() => onRead(sitting.start)}
            aria-label={`${sitting.title}, ${whenOf(sitting.at, now)}: ${summaryOf(sitting, messages)}`}>
            <LeafFace sitting={sitting} messages={messages} />
          </button>
        ))}
      <button type="button" className="leaf now" onClick={() => onRead(null)}>
        <span className="leaf-band">Now</span><strong>This conversation</strong><small>Back to now</small>
      </button>
    </nav>
  );
}

/** The earlier conversation on screen as one big leaf torn from the row: date band, fold, ruled paper. */
export function ReadingLeaf({ sitting, children }: { sitting: Sitting; children: ReactNode }) {
  const span = [clockOf(sitting.started), clockOf(sitting.at)].filter(Boolean);
  return (
    <article key={sitting.key} className="reading-leaf" aria-label={`Earlier conversation: ${sitting.title}`}>
      <header className="reading-band">
        <History size={14} aria-hidden="true" />
        <strong>{dayOf(sitting.at, { weekday: "short", day: "numeric", month: "short" })}</strong>
        <small>{span.length === 2 && span[0] !== span[1] ? `${span[0]}–${span[1]}` : span[0]} · read only</small>
      </header>
      <div className="reading-paper">{children}</div>
    </article>
  );
}

/** Where the message box was while you read: what came of the conversation, and Back to now. */
export function ReadingEnd({ sitting, messages, now, who, onRead }: {
  sitting: Sitting;
  messages: readonly ChatMessage[];
  now: number;
  /** Who starts fresh: the agent's name, or "Everyone here" in a room. */
  who: string;
  onRead: (start: number | null) => void;
}) {
  return (
    <div className="reading-end" role="region" aria-label="Reading an earlier conversation">
      <p>Ended {whenOf(sitting.at, now)} · <strong>{summaryOf(sitting, messages)}</strong>
        <small>{who} starts each conversation fresh, so you write in the current one.</small></p>
      <button type="button" className="primary-button" onClick={() => onRead(null)}>Back to now</button>
    </div>
  );
}
