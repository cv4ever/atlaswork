//! Signed approvals (agents-design D86 slice 3). Your Run of a command travels through the account, so on its own the
//! account could approve one: once this computer trusts a device, an approved order runs here only with that device's
//! passkey signature over this order (this computer, the proposal, its folder and command), checked here. A device is
//! trusted only in this computer's own window, after a native dialog the page can't click, showing the code the device
//! shows, so the account can offer a key but never make it trusted. Each signed approval runs once.

use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;
use p256::ecdsa::signature::Verifier;
use p256::ecdsa::{Signature, VerifyingKey};
use p256::pkcs8::DecodePublicKey;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// The most devices a computer trusts.
pub const MOST: usize = 20;

/// A device this computer trusts to approve: its passkey's id, its name, and its public key (SPKI, base64).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Approver {
    pub id: String,
    pub name: String,
    pub key: String,
}

/// A passkey's signature over an order, as WebAuthn returns it, each part base64url.
#[derive(Clone, Debug, Deserialize)]
pub struct Signed {
    pub credential: String,
    pub authenticator: String,
    pub client: String,
    pub signature: String,
}

/// What a device signs to approve a command on a computer (`approvalText` in src/running.ts says the same).
pub fn text(computer: &str, proposal: &str, folder: Option<&str>, command: &str) -> String {
    format!("atlaswork run\n{computer}\n{proposal}\n{}\n{command}", folder.unwrap_or(""))
}

/// The code a device and this computer both show for a key, so the person can see they match: 8 digits from its hash.
pub fn code(key: &str) -> String {
    let hash = Sha256::digest(key.as_bytes());
    let number = u32::from_be_bytes([hash[0], hash[1], hash[2], hash[3]]) % 100_000_000;
    format!("{:04} {:04}", number / 10_000, number % 10_000)
}

/// A device as a page offers it, checked: an id, a name and a P-256 public key.
pub fn approver(id: &str, name: &str, key: &str) -> Result<Approver, String> {
    let well_formed = (16..=400).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        && (1..=80).contains(&name.chars().count());
    let parsed = STANDARD.decode(key).ok().and_then(|der| VerifyingKey::from_public_key_der(&der).ok());
    if !well_formed || parsed.is_none() {
        return Err("That isn't a device this app can trust.".into());
    }
    Ok(Approver { id: id.into(), name: name.trim().into(), key: key.into() })
}

/// Whether `signed` is a trusted device's signature over `text`, made at one of `origins` for its relying party, with
/// the person there (user verified). Says why not.
pub fn check(signed: &Signed, approvers: &[Approver], text: &str, origins: &[&str]) -> Result<(), String> {
    let refused = || "This approval wasn't signed by a device this computer trusts. Add the device in Atlaswork here, then Run again.".to_string();
    let approver = approvers.iter().find(|approver| approver.id == signed.credential).ok_or_else(refused)?;
    let der = STANDARD.decode(&approver.key).map_err(|_| refused())?;
    let key = VerifyingKey::from_public_key_der(&der).map_err(|_| refused())?;
    let decode = |part: &str| URL_SAFE_NO_PAD.decode(part).map_err(|_| refused());
    let (authenticator, client, signature) = (decode(&signed.authenticator)?, decode(&signed.client)?, decode(&signed.signature)?);
    #[derive(Deserialize)]
    struct Client {
        #[serde(rename = "type")]
        kind: String,
        challenge: String,
        origin: String,
    }
    let said: Client = serde_json::from_slice(&client).map_err(|_| refused())?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(text.as_bytes()));
    let origin = origins.iter().find(|origin| **origin == said.origin);
    if said.kind != "webauthn.get" || said.challenge != challenge || origin.is_none() || authenticator.len() < 37 {
        return Err(refused());
    }
    // The relying party is the origin's host; flags must say the person was there (0x01) and verified (0x04).
    let host = origin.unwrap().split("://").nth(1).unwrap_or("").split(':').next().unwrap_or("");
    if authenticator[..32] != Sha256::digest(host.as_bytes())[..] || authenticator[32] & 0x05 != 0x05 {
        return Err(refused());
    }
    let signature = Signature::from_der(&signature).map_err(|_| refused())?;
    let mut message = authenticator;
    message.extend_from_slice(&Sha256::digest(&client));
    key.verify(&message, &signature).map_err(|_| refused())
}

#[cfg(test)]
mod tests {
    use super::*;
    use p256::ecdsa::signature::Signer;
    use p256::ecdsa::SigningKey;
    use p256::pkcs8::EncodePublicKey;

    const ORIGIN: &str = "https://app.atlaswork.app";

    fn device() -> (SigningKey, Approver) {
        let signing = SigningKey::from_slice(&[7u8; 32]).unwrap();
        let key = STANDARD.encode(VerifyingKey::from(&signing).to_public_key_der().unwrap().as_bytes());
        (signing, approver("cred-0123456789abcdef", "Carlos's phone", &key).unwrap())
    }

    /// What a browser's passkey returns for `text`, at `origin`, with `flags`.
    fn sign(signing: &SigningKey, text: &str, origin: &str, flags: u8) -> Signed {
        let host = origin.split("://").nth(1).unwrap().split(':').next().unwrap();
        let mut authenticator = Sha256::digest(host.as_bytes()).to_vec();
        authenticator.extend_from_slice(&[flags, 0, 0, 0, 1]);
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(text.as_bytes()));
        let client = format!(r#"{{"type":"webauthn.get","challenge":"{challenge}","origin":"{origin}","crossOrigin":false}}"#);
        let mut message = authenticator.clone();
        message.extend_from_slice(&Sha256::digest(client.as_bytes()));
        let signature: Signature = signing.sign(&message);
        Signed {
            credential: "cred-0123456789abcdef".into(),
            authenticator: URL_SAFE_NO_PAD.encode(authenticator),
            client: URL_SAFE_NO_PAD.encode(client),
            signature: URL_SAFE_NO_PAD.encode(signature.to_der().as_bytes()),
        }
    }

    #[test]
    fn a_trusted_devices_signature_over_this_order_approves_it_and_nothing_else_does() {
        let (signing, trusted) = device();
        let order = text("c1", "p1", Some("C:\\dev"), "pnpm test");
        let signed = sign(&signing, &order, ORIGIN, 0x05);
        assert_eq!(check(&signed, &[trusted.clone()], &order, &[ORIGIN]), Ok(()));
        assert!(check(&signed, &[], &order, &[ORIGIN]).is_err(), "an untrusted device");
        assert!(check(&signed, &[trusted.clone()], &text("c1", "p1", Some("C:\\dev"), "pnpm test --force"), &[ORIGIN]).is_err(), "another command");
        assert!(check(&signed, &[trusted.clone()], &text("c2", "p1", Some("C:\\dev"), "pnpm test"), &[ORIGIN]).is_err(), "another computer");
        assert!(check(&signed, &[trusted.clone()], &order, &["https://evil.example"]).is_err(), "another site");
        assert!(check(&sign(&signing, &order, ORIGIN, 0x01), &[trusted.clone()], &order, &[ORIGIN]).is_err(), "the person not verified");
        let other = SigningKey::from_slice(&[9u8; 32]).unwrap();
        assert!(check(&sign(&other, &order, ORIGIN, 0x05), &[trusted], &order, &[ORIGIN]).is_err(), "someone else's key under its id");
    }

    #[test]
    fn a_device_is_trusted_only_with_a_p256_key_and_both_sides_show_one_code() {
        let (_, trusted) = device();
        assert!(approver("cred-0123456789abcdef", "Phone", "bm90IGEga2V5").is_err());
        assert!(approver("short", "Phone", &trusted.key).is_err());
        assert_eq!(code(&trusted.key).len(), 9);
        assert_eq!(code("MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE"), "6662 3851", "the page's approvalCode gives the same");
        assert_eq!(text("c1", "p1", None, "hostname"), "atlaswork run\nc1\np1\n\nhostname", "the page's approvalText gives the same");
    }
}
