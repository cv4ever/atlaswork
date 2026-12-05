//! Secrets in a command's output (agents-design D86): what a command printed reaches its card and the AI model, so
//! before it leaves this computer the app blanks what looks like a secret: a private key block, the value after a
//! name such as password, token or apikey, a URL's password, a token with a known maker's prefix (GitHub, OpenAI,
//! Slack, AWS, Google, Supabase, Atlaswork's own), a JWT, and any long run of mixed letters and digits. It errs on the
//! side of blanking: a lost hash costs less than a leaked key. What's blanked reads `[hidden]`.

/// What replaces a secret.
pub const HIDDEN: &str = "[hidden]";

/// Names whose value is a secret, matched at the end of a name lowercased without `-` and `_`.
const NAMES: [&str; 13] = [
    "password", "passwd", "pwd", "secret", "secretkey", "token", "apikey", "accesskey", "privatekey", "clientsecret", "credential",
    "auth", "connectionstring",
];

/// Prefixes of tokens their makers publish, each followed by at least 12 more characters.
const PREFIXES: [&str; 20] = [
    "sk-", "sk_live_", "sk_test_", "rk_live_", "ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_", "glpat-", "xoxb-", "xoxp-",
    "AKIA", "ASIA", "AIza", "sb_secret_", "awc_", "npm_", "hf_",
];

/// Characters a word may be wrapped in, kept around what's blanked.
const WRAP: &[char] = &['"', '\'', '`', ',', ';', '(', ')', '[', ']', '{', '}', '<', '>'];

/// The output with what looks like a secret blanked.
pub fn hide(text: &str) -> String {
    let mut out = Vec::new();
    let mut in_key = false;
    for line in text.split('\n') {
        if line.contains("-----BEGIN") && line.contains("PRIVATE KEY") {
            in_key = !line.contains("-----END");
            out.push(HIDDEN.to_string());
        } else if in_key {
            in_key = !line.contains("-----END");
        } else {
            out.push(hide_line(line));
        }
    }
    out.join("\n")
}

/// What the word before asked of this one.
#[derive(Clone, Copy, PartialEq)]
enum Next {
    Nothing,
    /// A secret's name went by alone (`Password`), so a lone ":" or "=" may follow.
    Sign,
    /// The name and its ":" or "=" went by, so this word is its value.
    Value,
}

/// One line, its spacing kept.
fn hide_line(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut next = Next::Nothing;
    for (word, space) in words(line) {
        let core = word.trim_matches(WRAP);
        let shown = if core.is_empty() {
            word.to_string()
        } else if next == Next::Value {
            next = Next::Nothing;
            word.replacen(core, HIDDEN, 1)
        } else if next == Next::Sign && matches!(core, ":" | "=") {
            next = Next::Value;
            word.to_string()
        } else {
            let (shown, after) = hide_word(word, core);
            next = after;
            shown
        };
        out.push_str(&shown);
        out.push_str(space);
    }
    out
}

/// One word: `name=value` or `name:value` with a secret's name, a URL with a password, or a token on its own; and
/// what it asks of the next word.
fn hide_word(word: &str, core: &str) -> (String, Next) {
    if let Some(at) = core.find('=').or_else(|| core.find(':')) {
        let (name, value) = (&core[..at], &core[at + 1..]);
        if secret_name(name) && !value.starts_with("//") {
            if value.is_empty() {
                return (word.to_string(), Next::Value);
            }
            return (word.replacen(core, &format!("{}{HIDDEN}", &core[..=at]), 1), Next::Nothing);
        }
    }
    if secret_name(core) {
        return (word.to_string(), Next::Sign);
    }
    if let Some(shown) = url_password(core) {
        return (word.replacen(core, &shown, 1), Next::Nothing);
    }
    (if token(core) { word.replacen(core, HIDDEN, 1) } else { word.to_string() }, Next::Nothing)
}

/// Whether a name holds a secret: `Password`, `GITHUB_TOKEN`, `api-key`, `$env:OPENAI_API_KEY`; not `AccessKeyId`.
fn secret_name(name: &str) -> bool {
    let last = name.trim_start_matches('$').rsplit(':').next().unwrap_or("");
    let plain: String = last.chars().filter(|c| *c != '_' && *c != '-').collect::<String>().to_lowercase();
    !plain.is_empty() && plain.len() <= 40 && plain.chars().all(|c| c.is_ascii_alphanumeric())
        && NAMES.iter().any(|secret| plain.ends_with(secret))
}

/// A URL with a password (`https://user:pass@host`), with the password blanked.
fn url_password(core: &str) -> Option<String> {
    let scheme = core.find("://")? + 3;
    let at = scheme + core[scheme..].find('@')?;
    let colon = scheme + core[scheme..at].find(':')?;
    (colon + 1 < at).then(|| format!("{}{HIDDEN}{}", &core[..=colon], &core[at..]))
}

/// A token on its own: a known maker's prefix, a JWT, or a long run of mixed letters and digits that isn't a hash or a
/// GUID (only hex digits and dashes).
fn token(core: &str) -> bool {
    if !core.chars().all(|c| c.is_ascii_alphanumeric() || "+/=_-.".contains(c)) {
        return false;
    }
    if PREFIXES.iter().any(|prefix| core.starts_with(prefix) && core.len() >= prefix.len() + 12) {
        return true;
    }
    if core.starts_with("eyJ") && core.matches('.').count() == 2 && core.len() >= 30 {
        return true;
    }
    core.len() >= 32 && !core.contains('.')
        && !core.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
        && core.chars().any(|c| c.is_ascii_uppercase())
        && core.chars().any(|c| c.is_ascii_lowercase())
        && core.chars().any(|c| c.is_ascii_digit())
}

/// A line's words, each with the spacing after it.
fn words(line: &str) -> Vec<(&str, &str)> {
    let mut parts = Vec::new();
    let mut rest = line;
    while !rest.is_empty() {
        let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
        let (word, after) = rest.split_at(end);
        let gap = after.find(|c: char| !c.is_whitespace()).unwrap_or(after.len());
        parts.push((word, &after[..gap]));
        rest = &after[gap..];
    }
    parts
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_after_its_name_is_blanked_in_every_usual_form() {
        assert_eq!(hide("password=hunter2"), "password=[hidden]");
        assert_eq!(hide("GITHUB_TOKEN: abc123"), "GITHUB_TOKEN: [hidden]");
        assert_eq!(hide("Password    : hunter2"), "Password    : [hidden]");
        assert_eq!(hide("api-key = \"s3cret\""), "api-key = \"[hidden]\"");
        assert_eq!(hide("$env:OPENAI_API_KEY=abc"), "$env:OPENAI_API_KEY=[hidden]");
        assert_eq!(hide("Name : Carlos"), "Name : Carlos", "an ordinary name stays");
        assert_eq!(hide("tokens used: 42"), "tokens used: 42", "a count stays");
        assert_eq!(hide("AccessKeyId: AB12"), "AccessKeyId: AB12", "an id isn't the key");
    }

    #[test]
    fn known_tokens_jwts_url_passwords_and_key_blocks_are_blanked() {
        // Built here, so nothing in this file looks like a real secret.
        let github = format!("ghp_{}", "a1".repeat(10));
        assert_eq!(hide(&format!("using {github} now")), "using [hidden] now");
        let jwt = format!("eyJ{}.{}.{}", "h".repeat(12), "p".repeat(12), "s".repeat(12));
        assert_eq!(hide(&jwt), "[hidden]");
        assert_eq!(hide("postgres://app:pa55@db:5432/x"), "postgres://app:[hidden]@db:5432/x");
        let block = format!("a\n-----BEGIN {0}-----\nMIIB\n-----END {0}-----\nz", ["PRIVATE", "KEY"].join(" "));
        assert_eq!(hide(&block), "a\n[hidden]\nz");
        let mixed = "Zk9aQ2xv".repeat(5);
        assert_eq!(hide(&format!("x {mixed} y")), "x [hidden] y", "a long mixed run");
    }

    #[test]
    fn hashes_guids_paths_and_ordinary_output_stay() {
        let ordinary = "commit 4e9fe5e0a3c1b2d4e5f60718293a4b5c6d7e8f90\n\
            id 5d2f1c3a-0b1e-4c2d-9e8f-7a6b5c4d3e2f\n\
            C:\\Users\\Carlos\\AppData\\Local\\Atlaswork\\atlaswork-desktop.exe\n\
            M src/chat/WorksOnChoice.tsx\n  1 failed, 341 passed\n\
            Author: Carlos <c@example.com>";
        assert_eq!(hide(ordinary), ordinary);
    }
}
