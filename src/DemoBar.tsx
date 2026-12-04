// The demo's standing note (`?demo`, demoTour.ts): what this workspace is, one line on the status strip, with the way to your own.
import { ArrowRight, FlaskConical } from "lucide-react";

export default function DemoBar() {
  return (
    <aside className="demo-bar" aria-label="Demo workspace">
      <FlaskConical size={16} aria-hidden="true" />
      <p><strong>Demo workspace:</strong> try anything. Nothing is saved, and agents don't answer here.</p>
      <a className="primary-button" href="/">Start your own<ArrowRight size={16} aria-hidden="true" /></a>
    </aside>
  );
}
