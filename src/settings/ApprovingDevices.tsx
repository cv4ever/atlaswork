// Settings → Account → Computers: the devices that approve commands (agents-design D86 slice 3). Any device sets up a
// passkey here and shows the code it got; in a computer's own window, while commands are on there, each device also
// says whether this computer trusts it, with Trust or Stop trusting, each of which the app confirms in its own dialog.
// Once a computer trusts a device, it runs an approved command only with a trusted device's signature.
import { Fragment, useEffect, useState } from "react";
import { KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { approvalCode, canApprove, listApprovers, removeApprover, setUpApproving, thisApprover } from "../approving.ts";
import type { Approver } from "../approving.ts";
import { desktop } from "../desktop.ts";
import type { DesktopCommands } from "../desktop.ts";

type Coded = Approver & { code: string };

export function ApprovingDevices({ suggested, busy, run, trusted, onTrusted }: {
  /** A name for this device, as the computer form offers one. */
  suggested: string;
  busy: boolean;
  run: (work: () => Promise<void>, failed: string) => Promise<void>;
  /** This computer's trusted devices, in its own window while commands are on there. */
  trusted?: NonNullable<DesktopCommands["approvers"]>;
  onTrusted?: (commands: DesktopCommands) => void;
}) {
  const [approvers, setApprovers] = useState<Coded[]>([]);
  const [name, setName] = useState<string>();
  const mine = thisApprover();
  const coded = async (list: Approver[]) => Promise.all(list.map(async (approver) => ({ ...approver, code: await approvalCode(approver.key) })));
  useEffect(() => {
    let live = true;
    listApprovers().then(coded).then((list) => { if (live) setApprovers(list); }, () => undefined);
    return () => { live = false; };
  }, []);
  const named = (name ?? suggested).trim();
  const setUp = () => run(async () => {
    const made = await setUpApproving(named);
    setApprovers([...approvers.filter((item) => item.id !== made.id), ...await coded([made])]);
  }, "No passkey was set up. Try again.");
  const remove = (approver: Coded) => run(async () => {
    await removeApprover(approver.id);
    setApprovers(approvers.filter((item) => item.id !== approver.id));
  }, `${approver.name} wasn't removed. Try again.`);
  // The app's own dialog answers "Not now" or "Kept" when the person backs out: nothing to say then.
  const inApp = (work: () => Promise<DesktopCommands>, failed: string) => run(async () => {
    try { onTrusted?.(await work()); } catch (cause) { if (cause !== "Not now" && cause !== "Kept") throw cause; }
  }, failed);
  const trust = (approver: Coded) => inApp(() => desktop!.trustApprover(approver), `${approver.name} wasn't trusted. Try again.`);
  const untrust = (id: string, deviceName: string) => inApp(() => desktop!.untrustApprover(id), `${deviceName} is still trusted. Try again.`);
  // A device this computer trusts that the account no longer lists still approves here until it's untrusted.
  const gone = trusted?.filter((device) => !approvers.some((approver) => approver.id === device.id)) ?? [];
  return <>
    <div className="setting-row setting-row-stacked">
      <div><strong>Devices that approve commands</strong>
        <p>{trusted?.length ? "This computer runs a command you approve only when one of the devices it trusts signs the Run."
          : trusted ? "Trust a device here, and this computer runs a command you approve only when that device signs the Run."
          : "A device set up here confirms each Run with its passkey. Trust it in a computer's own Atlaswork window."}</p></div>
    </div>
    {approvers.map((approver) => {
      const here = trusted?.some((device) => device.id === approver.id);
      return <Fragment key={approver.id}>
        <div className="setting-row">
          <div><strong>{approver.name}</strong>
            <p>{approver.id === mine ? "This device · " : ""}Code {approver.code}{here ? " · Trusted here" : ""}</p></div>
          {trusted && (here
            ? <button className="secondary-button" disabled={busy} onClick={() => void untrust(approver.id, approver.name)}>Stop trusting</button>
            : <button className="secondary-button" disabled={busy} onClick={() => void trust(approver)}><ShieldCheck size={16} />Trust here</button>)}
          {!here && <button className="secondary-button" disabled={busy} onClick={() => void remove(approver)}><Trash2 size={16} />Remove</button>}
        </div>
      </Fragment>;
    })}
    {gone.map((device) => (
      <div className="setting-row" key={device.id}>
        <div><strong>{device.name}</strong><p>Code {device.code} · Trusted here, no longer in your account</p></div>
        <button className="secondary-button" disabled={busy} onClick={() => void untrust(device.id, device.name)}>Stop trusting</button>
      </div>
    ))}
    {!mine && canApprove() && <form className="account-form" onSubmit={(event) => { event.preventDefault(); if (named) void setUp(); }}>
      <input aria-label="This device's name" placeholder="My phone" maxLength={80} value={name ?? suggested} onChange={(event) => setName(event.target.value)} />
      <button className="secondary-button" disabled={busy || !named}><KeyRound size={16} />Approve with this device</button>
    </form>}
  </>;
}
