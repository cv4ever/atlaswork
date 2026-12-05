// How an agent looks while it thinks (agents-design D89): a small drawn mark from its trade, moving in Lucide's stroke
// at the text's size, with what it's doing in words. An agent whose portrait and role match no mark keeps the dots.
// Styles: `.pondering` in agents.css; every mark holds still under reduced motion.
import type { ReactElement } from "react";
import { atlasId } from "../model.ts";
import type { Agent } from "../model.ts";

type Mark = { kind: "wheel" | "coins" | "compass" | "book" | "sprout" | "globe"; doing: string };

/** The marks, first match wins, read from the agent's portrait and role so a renamed or custom agent still finds one. */
const marks: [RegExp, Mark][] = [
  [/^atlas$/, { kind: "globe", doing: "looking across everything" }],
  [/\b(helm|business|strateg|founder|manag|lead)/, { kind: "wheel", doing: "weighing it up" }],
  [/\b(ledger|bookkeep|financ|money|budget|account|tax)/, { kind: "coins", doing: "counting" }],
  [/\b(compass|guide|career|travel|trip|plann)/, { kind: "compass", doing: "finding the way" }],
  [/\b(scholar|mentor|tutor|study|learn|homework|language|quill|writ)/, { kind: "book", doing: "reading up" }],
  [/\b(garden|plant|health|coach|grow)/, { kind: "sprout", doing: "thinking it through" }],
];

export const markOf = (agent: Agent) =>
  marks.find(([pattern]) => pattern.test(agent.id === atlasId ? "atlas" : `${agent.portrait} ${agent.role}`.toLocaleLowerCase()))?.[1];

const drawings: Record<Mark["kind"], ReactElement> = {
  wheel: (
    <>
      <circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="12" r="1.5" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => <path key={turn} transform={`rotate(${turn} 12 12)`} d="M12 10.5V2.5" />)}
    </>
  ),
  coins: <><ellipse className="pondering-coin" cx="12" cy="19" rx="7" ry="2.5" /><ellipse className="pondering-coin" cx="12" cy="14.5" rx="7" ry="2.5" /><ellipse className="pondering-coin" cx="12" cy="10" rx="7" ry="2.5" /></>,
  compass: <><circle cx="12" cy="12" r="10" /><path className="pondering-needle" d="M12 5.5 14 12l-2 6.5L10 12z" /></>,
  book: <><path d="M12 6C9 4.5 5.5 4.5 3 5.5V19c2.5-1 6-1 9 .5z" /><path d="M12 6c3-1.5 6.5-1.5 9-.5V19c-2.5-1-6-1-9 .5z" /><path className="pondering-page" d="M12 6c2-1.2 4.5-1.4 7-.9v12.6c-2.5-.5-5-.3-7 .9z" /></>,
  sprout: <><path d="M4 21h16" /><path d="M12 21v-8" /><path className="pondering-leaf" d="M12 15c-4 0-6-2.5-6-5.5 3.5 0 6 2 6 5.5z" /><path className="pondering-leaf" d="M12 13c0-4 2.5-6.5 6.5-6.5 0 4-2.5 6.5-6.5 6.5z" /></>,
  globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><ellipse className="pondering-meridian" cx="12" cy="12" rx="4" ry="10" /></>,
};

/** The agent's mark while it thinks, or the plain dots when it has none. */
export function Pondering({ mark }: { mark?: Mark }) {
  if (!mark) return <><i /><i /><i /></>;
  return (
    <svg className={`pondering pondering-${mark.kind}`} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[mark.kind]}</svg>
  );
}
