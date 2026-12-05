// What a chat says before you write (agents-design D89): in a one-to-one chat nobody has written in yet, the agent's
// hello card (its face, which waves in once, its name and role, and the rest of its welcome); otherwise the welcome as
// a quiet line. And who has your latest message, whose face peeks round its bubble. Styles: `.chat-hello` in agents.css.
import { usePortraitSrc } from "../crewStyle.ts";
import type { Agent, ChatMessage } from "../model.ts";

/** The welcome without the greeting the card's heading already says ("Hi, I'm Helm, business strategist."). */
const afterGreeting = (welcome: string) => welcome.replace(/^(?:Welcome to Atlaswork\. )?(?:Hi\b[^.]*|I'm [^.]*)\.\s*/, "");

/** The welcome: `agent`'s hello card when given, else the plain line. */
export function Welcome({ agent, welcome }: { agent?: Agent; welcome: string }) {
  const portraitSrc = usePortraitSrc();
  if (!agent) return <div className="chat-message agent welcome-message"><p>{welcome}</p></div>;
  return (
    <div className="chat-hello">
      <img src={portraitSrc(agent)} alt="" />
      <div>
        <p className="chat-hello-name">Hi, I'm {agent.name}</p>
        {agent.role && <p className="chat-hello-role">{agent.role}</p>}
        <p>{afterGreeting(welcome)}</p>
      </div>
    </div>
  );
}

/** Who has your message at `index` (D89): whoever is writing to it, else the agent that answered it. */
export function readerOf(messages: ChatMessage[], index: number, typing: Agent | null | undefined, speaker: (id?: string) => Agent | undefined) {
  const answer = messages.slice(index + 1).find((message) => message.role === "agent");
  return typing ?? (answer && speaker(answer.agentId));
}
