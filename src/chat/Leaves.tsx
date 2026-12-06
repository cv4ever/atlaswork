// A chat's earlier conversations as tear-off calendar leaves (agents-design D94). In the live chat the leaves fold to a
// row of stubs (weekday and day, Now lit at the end) that unfold over the transcript when pointed at or tabbed into;
// while one is read the row stays open and that leaf's place is a dashed gap, because it opened below as one big leaf:
// its date band, a dashed fold, then ruled paper with the conversation, and what came of it where the box was.
// Styles: chat-panel.css.
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { History } from "lucide-react";
import { formatDate } from "../dates.ts";
import type { ChatMessage } from "../model.ts";
import type { Sitting } from "../sittings.ts";
import { summaryOf, whenOf } from "./ConversationSwitcher.tsx";

const dayOf = (at: string | undefined, options: Intl.DateTimeFormatOptions) => at ? formatDate(new Date(at), options) : "Earlier";
const clockOf = (at?: string) => at ? formatDate(new Date(at), { hour: "2-digit", minute: "2-digit" }) : "";

/** The row of leaves: every earlier conversation, oldest first, then Now. */
export function ConversationLeaves({ past, reading, messages, now, onRead }: {
  /** Earlier conversations, oldest first. */
  past: Sitting[];
  /** The one open below, if any: the row stays unfolded and its leaf is a gap. */
  reading?: Sitting;
  messages: readonly ChatMessage[];
  now: number;
  onRead: (start: number | null) => void;
}) {
  const row = useRef<HTMLElement>(null);
  // The newest leaves are the likeliest picks, so the row starts scrolled to its end, or to the leaf being read.
  useEffect(() => {
    row.current?.querySelector("[data-here]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [reading?.start, past.length]);
  return (
    <div className="leaves-slot" data-open={reading ? "" : undefined}>
      <nav ref={row} className="conversation-leaves" aria-label="Earlier conversations">
        {past.map((sitting) => sitting === reading
          ? <span key={sitting.key} className="leaf-gap" data-here="" aria-hidden="true">{dayOf(sitting.at, { weekday: "short", day: "numeric" })}</span>
          : (
            <button key={sitting.key} type="button" className="leaf" onClick={() => onRead(sitting.start)}
              aria-label={`${sitting.title}, ${whenOf(sitting.at, now)}: ${summaryOf(sitting, messages)}`}>
              <span className="leaf-band"><span>{dayOf(sitting.at, { weekday: "short", day: "numeric" })}</span><span className="leaf-month"> {dayOf(sitting.at, { month: "short" })}</span></span>
              <strong>{sitting.title}</strong>
              <small>{summaryOf(sitting, messages)}</small>
            </button>
          ))}
        <button type="button" className="leaf now" data-here={reading ? undefined : ""} aria-current={reading ? undefined : "true"} onClick={() => onRead(null)}>
          <span className="leaf-band"><span>Now</span></span>
          <strong>This conversation</strong>
          <small>{reading ? "Back to now" : "You're here"}</small>
        </button>
      </nav>
    </div>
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
