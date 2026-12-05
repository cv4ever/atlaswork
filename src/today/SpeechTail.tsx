// The tail of a card on the phone's Today (agents-design D86, Carlos's pick of 2026-12-05): a notch in the card's top
// edge pointing at its speaker's face in the crew row above, so the card speaks for that face instead of showing it
// again. Rendered as a direct child of the card; it follows the face as the row scrolls or the window resizes.
import { useLayoutEffect, useRef } from "react";

/** The tail stays this far inside the card's rounded corners; a face further out leaves the card without one. */
const cornerRoom = 24;

export function SpeechTail({ agentId }: { agentId: string }) {
  const tail = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mark = tail.current!;
    const card = mark.parentElement!;
    const row = card.closest(".phone-today")?.querySelector<HTMLElement>(".phone-crew");
    const face = row?.querySelector<HTMLElement>(`[data-agent="${CSS.escape(agentId)}"] img`);
    if (!row || !face) { mark.hidden = true; return; }
    // A speaker scrolled out of the row comes into view, so the tail always has a face to point at.
    const shown = row.getBoundingClientRect(), at = face.getBoundingClientRect();
    if (at.left < shown.left) row.scrollLeft += at.left - shown.left - cornerRoom;
    else if (at.right > shown.right) row.scrollLeft += at.right - shown.right + cornerRoom;
    const place = () => {
      const facing = face.getBoundingClientRect(), box = card.getBoundingClientRect();
      const x = facing.left + facing.width / 2 - box.left;
      mark.hidden = x < cornerRoom || x > box.width - cornerRoom;
      mark.style.setProperty("--tail-x", `${x}px`);
    };
    place();
    row.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => { row.removeEventListener("scroll", place); window.removeEventListener("resize", place); };
  }, [agentId]);
  return <span ref={tail} className="phone-card-tail" aria-hidden="true" />;
}
