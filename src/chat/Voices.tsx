// Who's talking (agents-design D93): your picture beside your messages, round as people are, which opens Settings →
// You; and under your latest message, who has it ("Seen", the face dropping in and nodding once just after you send),
// with a quiet offer to add a picture under your first message while you have none. Styles: chat-panel.css, agents.css.
import { useState } from "react";
import { UserRound } from "lucide-react";
import { usePortraitSrc } from "../crewStyle.ts";
import type { Agent } from "../model.ts";
import { Tip } from "../Popups.tsx";

/** You, as your messages show you: your picture, whether you chose one over the default initial, and what clicking it opens. */
export type You = { name: string; picture: string; chosen: boolean; onOpen?: () => void };

/** Your face at the start of a run of your messages; a dashed ring while you have no picture of your own. */
export function YouFace({ you }: { you: You }) {
  const unset = !you.chosen || undefined;
  if (!you.onOpen) return <span className="message-you" data-unset={unset}><img src={you.picture} alt={you.name || "You"} /></span>;
  return (
    <Tip label={you.chosen ? "Change your picture" : "Add your picture"}>
      <button type="button" className="message-you" data-unset={unset} onClick={you.onOpen}
        aria-label={you.chosen ? `${you.name || "You"}: change your picture` : "Add your picture"}><img src={you.picture} alt="" /></button>
    </Tip>
  );
}

/** Under your message: who has it, and (`offer`) the way to add a picture. Draws nothing when there's neither. */
export function UnderMessage({ at, readBy, offer }: { at?: string; readBy?: Agent; offer?: () => void }) {
  const portraitSrc = usePortraitSrc();
  // The face arrives once, for a message just sent; an older one shows it still.
  const [drawnAt] = useState(Date.now);
  if (!readBy && !offer) return null;
  return (
    <div className="message-under">
      {offer && <button type="button" className="message-picture" onClick={offer}><UserRound size={12} aria-hidden="true" />Add your picture</button>}
      {readBy && <Tip label={`Read by ${readBy.name}`}><span className="message-seen" data-fresh={(at && drawnAt - Date.parse(at) < 30_000) || undefined}>
        <img src={portraitSrc(readBy)} alt="" /><span>Seen</span></span></Tip>}
    </div>
  );
}
