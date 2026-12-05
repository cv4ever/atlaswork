// D86 follow-ups: where an agent works (D2) and what it does with a command's output (D1), three options each.
const icon = (name, size = "") => `<svg class="icon ${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const monitor = `<svg class="icon s12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`;
const term = `<svg class="icon s14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m7 11 2-2-2-2M11 13h4"/></svg>`;
const atlas = "/atlas.webp";
const head = (sub = "Fixing the build", extra = "") => `<div class="panel-head"><h4>Atlas</h4><small>${sub}</small>${extra}</div>`;
const you = (text) => `<div class="msg you">${text}</div>`;
const agent = (text, time = "14:02", extra = "") => `<div class="msg agent"><div class="meta"><img src="${atlas}" alt=""><b>Atlas</b> ${time}</div><p>${text}</p>${extra}</div>`;
const transcript = (body) => `<div class="transcript">${body}</div>`;
const composer = ({ line = "", text = "", focus = false, above = "" } = {}) => `
  <div class="composer">${above}<div class="box${focus ? " focus" : ""}">${line}
    <div class="text${text ? "" : " empty"}">${text || "Message Atlas…"}</div>
    <div class="tools"><span class="tool">${icon("paperclip")}</span><span class="tool">${icon("mic")}</span><span class="meter"><i></i>Context</span><span class="send">${icon("arrow-up", "s18")}</span></div>
  </div></div>`;
const panel = (body) => `<div class="panel">${body}</div>`;
const card = ({ cmd = "pnpm test", on = "Thanos", why = "Run the tests to see what fails · in D:\\dev\\atlaswork", result = "", actions = "", steps = "" } = {}) => `
  <div class="card"><div class="head"><span>${term} Command</span><span>on ${on}</span></div><pre>${cmd}</pre><span class="where">${why}</span>${steps}${result}${actions}</div>`;
const ran = (text = "Ran on Thanos in 41 s · exit 1", extra = "") => `<div class="result"><span>${icon("check", "s14")} ${text}</span>${extra}</div>`;
const line = (on, open = false) => `<div class="line"><span class="who">Atlas on</span><button>Atlaswork${icon("chevron-down", "s12")}</button><span class="sep">·</span><button class="${open ? "open" : ""}">${monitor}${on}${icon("chevron-down", "s12")}</button></div>`;
const pop = `
  <div class="pop" role="dialog" aria-label="Where Atlas works" style="bottom: 150px">
    <div class="group-label">Works on</div>
    <button class="row"><span class="name"><b>Any computer</b><small>Where the files are, else the first that's on</small></span></button>
    <button class="row on"><span class="dot"></span><span class="name"><b>Thanos</b><small>Seen just now · commands, search</small></span><span class="check">${icon("check", "s14")}</span></button>
    <button class="row hover"><span class="dot"></span><span class="name"><b>drdoom</b><small>Seen 2 min ago · search</small></span></button>
    <button class="row"><span class="dot off"></span><span class="name"><b>No computer</b><small>Only your workspace</small></span></button>
    <hr><div class="pop-foot"><span>Applies to</span><span class="scope"><button aria-pressed="true">This chat</button><button aria-pressed="false">Atlas always</button></span></div>
  </div>`;

const draw = (id, frames) => {
  document.getElementById(id).innerHTML = frames.map(([title, caption, html], i) =>
    `<figure class="frame-wrap" data-shot="${id}-${i + 1}">${html}<figcaption><b>${title}.</b> ${caption}</figcaption></figure>`).join("");
};

draw("d2o1", [
  ["At rest", "The line names the computer. A full-write agent's commands go there; searches stay there too.",
    panel(head() + transcript(you("Run the tests and tell me what's broken.")) + composer({ line: line("Thanos"), focus: true, text: "Run the tests and tell me what's broken." }))],
  ["Open", "Your computers with a dot for on or off and what each allows. Any keeps today's behaviour; No computer keeps the agent off them.",
    panel(head() + transcript(you("Run the tests and tell me what's broken.")) + pop + composer({ line: line("Thanos", true) }))],
]);
draw("d2o2", [
  ["Agent dialog", "Permissions gets a Works on field, next to Run commands.",
    panel(`<div class="panel-head"><h4>Atlas</h4><small>Permissions</small></div>
      <div class="field"><b>Works on</b><span class="select">${monitor} Thanos ${icon("chevron-down", "s12")}</span><small>Commands and searches go to this computer. Any lets Atlas pick.</small></div>
      <div class="field"><b>Run commands</b><small>On computers where you let agents run them.</small></div>`)],
  ["In the chat", "The header says where Atlas works; the box is unchanged.",
    panel(head("Fixing the build", `<span class="head-chip">${monitor} Thanos</span>`) + transcript(you("Run the tests and tell me what's broken.")) + composer({ text: "", focus: false }))],
]);
draw("d2o3", [
  ["Typing", "@ lists your computers; the pick becomes a chip and holds for this message.",
    panel(head() + transcript(you("Run the tests.")) + composer({ focus: true, text: `Run the tests on <span class="mention">${monitor} Thanos</span> and tell me what's broken.` }))],
]);

draw("d1o1", [
  ["After it ran", "The card shows the result; under it the agent reads the output and answers by itself.",
    panel(head() + transcript(you("Run the tests and tell me what's broken.")
      + agent("I'll run the tests on Thanos.", "14:02", card({ result: ran(), actions: "" }))
      + `<div class="read-line">${icon("sparkles", "s12")} Atlas read what it printed</div>`
      + agent("One test fails: <b>running.test.ts</b> expects the old card wording. The other 341 pass. Want me to update the test?", "14:03")) + composer())],
]);
draw("d1o2", [
  ["After it ran", "The output stays on the card until you hand it over.",
    panel(head() + transcript(you("Run the tests and tell me what's broken.")
      + agent("I'll run the tests on Thanos.", "14:02", card({ result: ran(), actions: `<div class="actions"><button class="btn quiet">${icon("sparkles", "s14")} Ask Atlas about this</button></div>` }))) + composer())],
]);
draw("d1o3", [
  ["One reply, several steps", "Each command is a step with its result; one off the list waits for Run and the reply goes on after it.",
    panel(head() + transcript(you("Find out why the build fails.")
      + agent("Working on it on Thanos.", "14:02", `<div class="card"><div class="head"><span>${term} 3 steps</span><span>on Thanos</span></div>
        <div class="step">${icon("check", "s14")}<code>git status</code><small>clean · 0.4 s</small></div>
        <div class="step">${icon("check", "s14")}<code>pnpm test</code><small>1 failed, 341 passed · 41 s</small></div>
        <div class="step">${icon("hourglass", "s14")}<code>pnpm install</code><small>Not on Thanos's allow list</small></div>
        <div class="actions"><button class="btn primary">Run on Thanos</button><button class="btn quiet">Stop here</button></div></div>`)) + composer())],
]);

document.querySelectorAll("[data-theme-pick]").forEach((button) => button.addEventListener("click", () => {
  document.documentElement.dataset.theme = button.dataset.themePick;
  document.querySelectorAll("[data-theme-pick]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
}));
