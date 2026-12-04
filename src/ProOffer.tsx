// Pro as it stands before it's on sale (launch plan D12, step 2): its price, the hosted model's 14-day trial a Free
// account may ask for, and a founding-year reservation that charges nothing. Settings → Account and Settings → AI
// model show it, and Ready's Atlaswork card; signed out it says to sign in. Pro accounts don't see it.
import { useState } from "react";
import { CircleCheck, Sparkles } from "lucide-react";
import { mayRequestTrial, requestTrial, reservePro } from "./allowance.ts";
import type { Standing } from "./allowance.ts";

/** `standing` undefined: signed out, so the card only tells what Pro is and where to sign in. */
export function ProOffer({ standing }: { standing?: Standing }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (standing?.plan === "pro") return null;
  const run = (change: () => Promise<void>) => {
    setBusy(true);
    setError("");
    change().catch((cause: Error) => setError(cause.message)).finally(() => setBusy(false));
  };
  return (
    <div className="pro-offer">
      <div className="pro-offer-head"><strong><Sparkles size={16} aria-hidden="true" />Pro</strong><span>€8 a month or €72 a year</span></div>
      <p>Every agent and routine answers on Atlaswork's own model: no API key, no provider account. Pro isn't on sale yet.
        Founding members pay <strong>€48 for their first year</strong>.</p>
      {!standing ? <p className="settings-note">Sign in to try it free for 14 days or reserve the founding year.</p> : <>
        <div className="settings-actions">
          {mayRequestTrial(standing) && (standing.trialRequested
            ? <span className="pro-offer-done" role="status"><CircleCheck size={16} aria-hidden="true" />Trial asked for</span>
            : <button type="button" className="primary-button" disabled={busy} onClick={() => run(requestTrial)}>Try Pro free for 14 days</button>)}
          {standing.reserved ? <>
            <span className="pro-offer-done"><CircleCheck size={16} aria-hidden="true" />Founding year reserved</span>
            <button type="button" className="text-button" disabled={busy} onClick={() => run(() => reservePro(false))}>Cancel reservation</button>
          </> : <button type="button" className="secondary-button" disabled={busy} onClick={() => run(() => reservePro(true))}>Reserve the founding year</button>}
        </div>
        <p className="settings-note">
          {mayRequestTrial(standing) && standing.trialRequested ? "Your trial starts once we confirm it; this page then shows the days left. " : ""}
          {standing.reserved ? "No charge until Pro opens. We'll email you then, and you decide."
            : "No charge now: we'll email you when Pro opens, and you decide then."}
        </p>
      </>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
