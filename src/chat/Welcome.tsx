// What an empty chat says before you write (agents-design D93): in a one-to-one chat, the agent's hello card (its
// face, which waves in once, a greeting and one line, Atlas asking for the week's plate); in a room, who's here.
// Once anything is written the welcome is gone. And who has your latest message, whose face arrives under it (X1).
// Styles: `.chat-hello` in agents.css.
import { usePortraitSrc } from "../crewStyle.ts";
import type { Welcome as WelcomeWords } from "../agents.ts";
import type { Agent, ChatMessage } from "../model.ts";

/** The welcome: `agent`'s hello card when given, else the room's line. */
export function Welcome({ agent, welcome }: { agent?: Agent; welcome: WelcomeWords }) {
  const portraitSrc = usePortraitSrc();
  if (!agent) return <p className="chat-welcome-line">{welcome.line}</p>;
  return (
    <div className="chat-hello">
      <img src={portraitSrc(agent)} alt="" />
      <div>
        <p className="chat-hello-hi">{welcome.hi}</p>
        <p className="chat-hello-line">{welcome.line}</p>
        {welcome.note && <p className="chat-hello-note">{welcome.note}</p>}
      </div>
    </div>
  );
}

/** Who has your message at `index` (D89): whoever is writing to it, else the agent that answered it. */
export function readerOf(messages: ChatMessage[], index: number, typing: Agent | null | undefined, speaker: (id?: string) => Agent | undefined) {
  const answer = messages.slice(index + 1).find((message) => message.role === "agent");
  return typing ?? (answer && speaker(answer.agentId));
}
