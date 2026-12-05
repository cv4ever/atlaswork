// Approving commands with a device (agents-design D86 slice 3). A device sets up a passkey for approving and offers
// its public key to the account (`add_approver`, migration 20261205200000_approvers.sql); a computer trusts it only in
// its own window, after a native dialog showing the code both show (`approvalCode`). From then on this device's Run of
// a command on that computer carries the passkey's signature over the order (`signApproval`), which the computer
// checks (desktop/src-tauri/src/approve.rs). The passkey never leaves the device; the account keeps only its public key.
import { account } from "./account.ts";
import type { Signed } from "./running.ts";
export { approvalCode } from "./running.ts";

/** This device's approving passkey's id, kept on this device only. */
const kept = "atlaswork.approver";

/** A device that approves commands, as the account lists it: its passkey's id, its name and public key (SPKI, base64). */
export type Approver = { id: string; name: string; key: string };

const bytes = (text: string) => new TextEncoder().encode(text);
const base64url = (data: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sha256 = async (data: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", data));

/** Whether this browser can hold a passkey at all. */
export const canApprove = () => typeof window !== "undefined" && "PublicKeyCredential" in window && !!navigator.credentials;

/** This device's approving passkey's id, once it set one up here. */
export function thisApprover(): string | null {
  try { return localStorage.getItem(kept); } catch { return null; }
}

/** The account's approving devices, oldest first. */
export async function listApprovers(): Promise<Approver[]> {
  if (!account) return [];
  const rows = await account.read("approvers?select=id,name,public_key&order=created_at");
  return (Array.isArray(rows) ? rows : []).flatMap((row: Record<string, unknown>) =>
    typeof row.id === "string" && typeof row.name === "string" && typeof row.public_key === "string" ? [{ id: row.id, name: row.name, key: row.public_key }] : []);
}

/**
 * Sets up a passkey on this device for approving commands (Windows Hello, the phone's lock and the like), offers its
 * public key to the account as `name`, and keeps its id here. Throws why not, or when the person cancels.
 */
export async function setUpApproving(name: string): Promise<Approver> {
  if (!account) throw new Error("Sign in first, from Settings → Account.");
  if (!canApprove()) throw new Error("This browser can't hold a passkey.");
  const made = await navigator.credentials.create({ publicKey: {
    rp: { id: location.hostname, name: "Atlaswork" },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: `Approvals on ${name}`, displayName: name },
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    authenticatorSelection: { userVerification: "required", residentKey: "discouraged" },
    attestation: "none",
    timeout: 120_000,
  } }).catch(() => null) as PublicKeyCredential | null;
  const response = made?.response as AuthenticatorAttestationResponse | undefined;
  const der = response?.getPublicKey?.();
  if (!made || !der || response?.getPublicKeyAlgorithm?.() !== -7) throw new Error("No passkey was set up. Try again.");
  const approver = { id: made.id, name, key: btoa(String.fromCharCode(...new Uint8Array(der))) };
  if (await account.rpc("add_approver", { p_id: approver.id, p_name: name, p_key: approver.key }) !== true) throw new Error("That passkey couldn't be added. Try again.");
  try { localStorage.setItem(kept, approver.id); } catch { /* it still approves until this browser forgets it */ }
  return approver;
}

/** Removes an approving device from the account, and from this device when it's this one. */
export async function removeApprover(id: string): Promise<void> {
  if (!account) throw new Error("Sign in first, from Settings → Account.");
  await account.rpc("remove_approver", { p_id: id });
  if (thisApprover() === id) try { localStorage.removeItem(kept); } catch { /* nothing kept */ }
}

/**
 * This device's passkey signature over `text` (`approvalText` in running.ts), the person there and verified; undefined
 * when this device doesn't approve. Throws when the person cancels, so nothing is approved unsigned by accident.
 */
export async function signApproval(text: string): Promise<Signed | undefined> {
  const id = thisApprover();
  if (!id || !canApprove()) return undefined;
  const got = await navigator.credentials.get({ publicKey: {
    challenge: await sha256(bytes(text)),
    rpId: location.hostname,
    allowCredentials: [{ type: "public-key", id: fromBase64url(id) }],
    userVerification: "required",
    timeout: 120_000,
  } }).catch(() => null) as PublicKeyCredential | null;
  const response = got?.response as AuthenticatorAssertionResponse | undefined;
  if (!got || !response) throw new Error("Run needs this device's confirmation.");
  return { credential: got.id, authenticator: base64url(response.authenticatorData), client: base64url(response.clientDataJSON),
    signature: base64url(response.signature) };
}
