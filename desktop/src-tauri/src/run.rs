//! Commands on this computer (agents-design D86). The helper, which stays read-only, hands the app a command job's
//! order on its stdout; the app runs it here only while commands are on, and one nobody approved only when it starts
//! with an entry on this computer's own allow list and chains nothing. It runs in PowerShell as the person, without
//! admin rights and without a window, in the folder it names or their home folder, for at most two minutes (then the
//! process tree is stopped), keeping the first 8,000 characters of what it printed. What each job came to is kept in
//! `runs.json` beside the settings, so an order that comes again gets the same answer instead of running twice.

use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// How long a command may run before it's stopped.
pub const LIMIT: Duration = Duration::from_secs(120);
/// The most output a card keeps (the agent function refuses more).
pub const OUTPUT_CHARS: usize = 8_000;
/// The allow list's size, and one entry's length.
pub const ENTRIES: usize = 50;
pub const ENTRY_CHARS: usize = 200;
/// The jobs whose answer this computer remembers.
const KEPT: usize = 200;

/// A command job's order: the command, the folder it runs in, whether the person approved it, and the passkey
/// signature that approval carries (approve.rs), once this computer trusts a device.
#[derive(Deserialize)]
pub struct Order {
    pub job: String,
    #[serde(default)]
    pub proposal: String,
    pub command: String,
    pub folder: Option<String>,
    pub approved: bool,
    pub signed: Option<crate::approve::Signed>,
}

/// What the app tells the helper about a job: what the command printed and how it ended (no exit code when it was
/// stopped at its limit), that it isn't on the allow list, or why it ran nothing.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Outcome {
    Ran {
        job: String,
        exit: Option<i32>,
        output: String,
        ms: u64,
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        stopped: bool,
    },
    Unlisted { job: String, unlisted: bool },
    Failed { job: String, failed: String },
}

impl Outcome {
    fn job(&self) -> &str {
        match self {
            Outcome::Ran { job, .. } | Outcome::Unlisted { job, .. } | Outcome::Failed { job, .. } => job,
        }
    }
}

/// Whether a command does more than one thing: a separator, a pipe, a redirect, a subexpression, a script block, an
/// escape or a second line. Such a command never runs on the allow list, and no entry may hold one.
pub fn chained(command: &str) -> bool {
    command.chars().any(|c| matches!(c, ';' | '&' | '|' | '<' | '>' | '`' | '{' | '}' | '\n' | '\r'))
        || command.contains("$(")
        || command.contains("@(")
}

/// A command as the list compares it: trimmed, its runs of spaces one space, without case.
fn plain(command: &str) -> String {
    command.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase()
}

/// Whether the allow list lets `command` run without the person's Run: it chains nothing and is an entry, or an entry
/// followed by more words (`git status` allows `git status --short`, not `git statusx`).
pub fn allowed(command: &str, list: &[String]) -> bool {
    if chained(command) {
        return false;
    }
    let command = plain(command);
    list.iter().map(|entry| plain(entry)).any(|entry| !entry.is_empty() && (command == entry || command.starts_with(&format!("{entry} "))))
}

/// An entry for the allow list as the person typed it, trimmed, or why it can't be one.
pub fn entry(text: &str) -> Result<String, String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return Err("Write a command first.".into());
    }
    if text.chars().count() > ENTRY_CHARS {
        return Err(format!("Keep it under {ENTRY_CHARS} characters."));
    }
    if chained(&text) {
        return Err("One command only: no ; & | > < $( or { }.".into());
    }
    Ok(text)
}

/// What this computer remembers of the jobs it ran, newest last, and the proposals a signed approval ran, so each runs once.
#[derive(Default, Serialize, Deserialize)]
pub struct Log {
    runs: Vec<Outcome>,
    #[serde(default)]
    signed: Vec<String>,
}

pub fn load(path: &Path) -> Log {
    std::fs::read_to_string(path).ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default()
}

pub fn save(path: &Path, log: &Log) -> std::io::Result<()> {
    std::fs::write(path, serde_json::to_vec(log)?)
}

impl Log {
    /// The answer a job already got here.
    pub fn answered(&self, job: &str) -> Option<Outcome> {
        self.runs.iter().find(|outcome| outcome.job() == job).cloned()
    }

    pub fn keep(&mut self, outcome: &Outcome) {
        self.runs.push(outcome.clone());
        let over = self.runs.len().saturating_sub(KEPT);
        self.runs.drain(..over);
    }

    /// Whether a signed approval of `proposal` already ran a command here.
    pub fn signed_before(&self, proposal: &str) -> bool {
        self.signed.iter().any(|kept| kept == proposal)
    }

    /// Remembers that a signed approval of `proposal` ran.
    pub fn keep_signed(&mut self, proposal: &str) {
        self.signed.push(proposal.to_string());
        let over = self.signed.len().saturating_sub(KEPT * 5);
        self.signed.drain(..over);
    }
}

/// Where a command runs: the folder it names, when that's a folder on this computer, else `home`.
pub fn folder(named: Option<&str>, home: &Path) -> Result<PathBuf, String> {
    let Some(named) = named.map(str::trim).filter(|named| !named.is_empty()) else {
        return Ok(home.to_path_buf());
    };
    let path = PathBuf::from(named);
    if path.is_absolute() && path.is_dir() {
        Ok(path)
    } else {
        Err(format!("There's no folder {named} on this computer."))
    }
}

/// The first `OUTPUT_CHARS` characters of what a command printed, secrets blanked (`secrets.rs`), saying when more was
/// cut.
pub fn kept_output(stdout: &[u8], stderr: &[u8]) -> String {
    let (out, err) = (String::from_utf8_lossy(stdout), String::from_utf8_lossy(stderr));
    let both = crate::secrets::hide(&match (out.trim_end(), err.trim_end()) {
        (out, "") => out.to_string(),
        ("", err) => err.to_string(),
        (out, err) => format!("{out}\n{err}"),
    });
    if both.chars().count() <= OUTPUT_CHARS {
        return both;
    }
    let note = "\n… (cut at 8,000 characters)";
    let mut kept: String = both.chars().take(OUTPUT_CHARS - note.chars().count()).collect();
    kept.push_str(note);
    kept
}

/// Reads all of a pipe on its own thread, keeping at most a few times what a card shows, so a chatty command never
/// blocks on a full pipe.
fn drain(pipe: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut kept = Vec::new();
        let Some(mut pipe) = pipe else { return kept };
        let mut chunk = [0u8; 8192];
        while let Ok(read) = pipe.read(&mut chunk) {
            if read == 0 {
                break;
            }
            if kept.len() < OUTPUT_CHARS * 4 {
                kept.extend_from_slice(&chunk[..read]);
            }
        }
        kept
    })
}

/// Runs `command` in PowerShell in `folder`, as the person, with no window and nothing to read from, for at most `limit`.
pub fn run(job: String, command: &str, folder: &Path, limit: Duration) -> Outcome {
    let started = Instant::now();
    let mut shell = Command::new("powershell.exe");
    shell
        .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command"])
        .arg(format!("[Console]::OutputEncoding = [Text.Encoding]::UTF8; {command}"))
        .current_dir(folder)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        shell.creation_flags(0x0800_0000);
    }
    let mut child = match shell.spawn() {
        Ok(child) => child,
        Err(error) => return Outcome::Failed { job, failed: format!("PowerShell didn't start on this computer: {error}") },
    };
    let (stdout, stderr) = (drain(child.stdout.take()), drain(child.stderr.take()));
    let mut stopped = false;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if started.elapsed() >= limit => {
                // Stops what it started too, not only PowerShell.
                let _ = Command::new("taskkill").args(["/PID", &child.id().to_string(), "/T", "/F"]).stdout(Stdio::null()).stderr(Stdio::null()).status();
                let _ = child.kill();
                stopped = true;
                break child.wait().ok();
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(_) => break None,
        }
    };
    let output = kept_output(&stdout.join().unwrap_or_default(), &stderr.join().unwrap_or_default());
    let ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    Outcome::Ran { job, exit: if stopped { None } else { status.and_then(|status| status.code()) }, output, ms, stopped }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn list(entries: &[&str]) -> Vec<String> {
        entries.iter().map(|entry| entry.to_string()).collect()
    }

    #[test]
    fn the_list_lets_an_entry_and_its_arguments_run_and_nothing_chained() {
        let allow = list(&["git status", "pnpm test"]);
        assert!(allowed("git status", &allow));
        assert!(allowed("  GIT   status --short ", &allow));
        assert!(allowed("pnpm test src/a.test.ts", &allow));
        assert!(!allowed("git statusx", &allow), "a longer word isn't the entry");
        assert!(!allowed("git push", &allow));
        for chain in ["git status; Remove-Item x", "git status & calc", "git status | Out-File x", "git status > x", "git status $(Remove-Item x)",
            "git status @(1)", "git status {x}", "git status `n calc", "git status\nRemove-Item x", "git status && del x"] {
            assert!(!allowed(chain, &allow), "{chain}");
        }
        assert!(!allowed("anything", &list(&["", "  "])), "an empty entry allows nothing");
    }

    #[test]
    fn an_entry_is_one_plain_command() {
        assert_eq!(entry("  git   status "), Ok("git status".into()));
        assert!(entry(" ").is_err());
        assert!(entry("git status; calc").is_err());
        assert!(entry(&"x".repeat(ENTRY_CHARS + 1)).is_err());
    }

    #[test]
    fn output_keeps_both_pipes_and_is_cut_to_what_a_card_holds() {
        assert_eq!(kept_output(b"done\n", b""), "done");
        assert_eq!(kept_output(b"", b"oops\n"), "oops");
        assert_eq!(kept_output(b"out", b"err"), "out\nerr");
        let long = kept_output("é".repeat(OUTPUT_CHARS + 10).as_bytes(), b"");
        assert_eq!(long.chars().count(), OUTPUT_CHARS);
        assert!(long.ends_with("(cut at 8,000 characters)"));
    }

    #[test]
    fn a_job_answered_once_keeps_its_answer_and_old_ones_go() {
        let mut log = Log::default();
        for n in 0..=KEPT {
            log.keep(&Outcome::Unlisted { job: n.to_string(), unlisted: true });
        }
        assert_eq!(log.answered("0"), None, "the oldest went");
        assert_eq!(log.answered(&KEPT.to_string()), Some(Outcome::Unlisted { job: KEPT.to_string(), unlisted: true }));
        let text = serde_json::to_string(&Outcome::Ran { job: "j".into(), exit: Some(0), output: "ok".into(), ms: 5, stopped: false }).unwrap();
        assert_eq!(text, r#"{"job":"j","exit":0,"output":"ok","ms":5}"#);
        assert!(matches!(serde_json::from_str::<Outcome>(&text).unwrap(), Outcome::Ran { .. }));
    }

    #[test]
    fn a_folder_is_one_on_this_computer_or_home() {
        let home = std::env::temp_dir();
        assert_eq!(folder(None, &home), Ok(home.clone()));
        assert_eq!(folder(Some(" "), &home), Ok(home.clone()));
        assert_eq!(folder(Some(home.to_str().unwrap()), Path::new("C:\\")), Ok(home.clone()));
        assert!(folder(Some("relative\\x"), &home).is_err());
        assert!(folder(Some("C:\\no\\such\\folder\\here"), &home).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn a_command_runs_in_its_folder_and_one_past_its_limit_is_stopped() {
        let here = std::env::temp_dir();
        let Outcome::Ran { exit, output, stopped, .. } = run("j1".into(), "Write-Output 'héllo'; exit 3", &here, LIMIT) else { panic!("it ran") };
        assert_eq!((exit, output.as_str(), stopped), (Some(3), "héllo", false));
        let Outcome::Ran { exit, stopped, ms, .. } = run("j2".into(), "Start-Sleep -Seconds 30", &here, Duration::from_secs(1)) else { panic!("it ran") };
        assert_eq!((exit, stopped), (None, true));
        assert!(ms < 10_000, "stopped near its limit, not after 30 s: {ms} ms");
    }
}
