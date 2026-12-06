// The typing indicator at the foot of the transcript (agents-design D81): who is replying (its face in the margin and
// its name, as every reply has, D93), the steps the reply already took ticked and small, and the one it's on beside the
// agent's thinking mark (D89, else dots), each with its tool's icon (Google Calendar's own mark); before its first
// step, what the mark says the agent is doing.
import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { usePortraitSrc } from "../crewStyle.ts";
import type { Agent } from "../model.ts";
import type { Step } from "../room/types.ts";
import { markOf, Pondering } from "./Pondering.tsx";
import { SourceIcon } from "./SourceIcon.tsx";
import { sourceKind } from "./sources.ts";

const StepIcon = ({ step }: { step: Step }) => {
  const kind = sourceKind(step.tool);
  return kind ? <SourceIcon kind={kind} /> : null;
};

export function Typing({ agent, hue, steps }: { agent: Agent; hue?: string; steps?: Step[] }) {
  const portraitSrc = usePortraitSrc();
  const current = steps?.at(-1);
  const mark = markOf(agent);
  return (
    <div className="chat-message agent typing gutter" style={hue ? { "--speaker-hue": hue } as CSSProperties : undefined}
      aria-label={current ? `${agent.name}: ${current.text}` : `${agent.name} is writing`}>
      <div className="message-speaker"><img src={portraitSrc(agent)} alt="" />{agent.name}</div>
      {steps && steps.length > 1 && (
        <ol className="typing-done" aria-label="Done so far">
          {steps.slice(0, -1).map((step, index) => <li key={index}><Check size={12} aria-hidden="true" /><StepIcon step={step} />{step.text}</li>)}
        </ol>
      )}
      <p><Pondering mark={mark} />{current ? <span className="typing-step" role="status"><StepIcon step={current} />{current.text}…</span>
        : mark && <span className="typing-step">{agent.name} is {mark.doing}…</span>}</p>
    </div>
  );
}
